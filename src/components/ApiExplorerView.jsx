import React, { useState } from 'react';
import { Terminal, Send, Trash2, Copy, Check, Globe } from 'lucide-react';
import { API_ENDPOINTS, PROXY_TARGET_URL } from '../services/bb84ApiClient.js';

const EXAMPLE_BODIES = {
  '/api/simulation/run': {
    num_qubits: 60000,
    seed: 1,
    channel: {
      fiber_length_km: 5,
      noise: [{ type: 'depolarizing', qber: 0.02 }],
    },
  },
  '/api/attacks/validate': {
    name: 'intercept_resend',
    enabled: true,
    parameters: { interception_probability: 0.2 },
  },
  '/api/security/analyze': {
    simulation_id: 'sim-...',
    settings: {
      abort_threshold: 0.11,
      confidence: 0.99,
    },
  },
  '/api/security/qber': {
    alice_sample: '0110100110101100',
    bob_sample: '0110100110111100',
    settings: { confidence: 0.99 },
  },
  '/api/encryption/encrypt': {
    key_id: 'key-...',
    plaintext: 'hello',
    context: 'session-1',
    party: 'alice',
  },
  '/api/encryption/decrypt': {
    key_id: 'key-...',
    message: { nonce: '', ciphertext: '', associated_data: '' },
    salt: '',
    context: 'session-1',
    party: 'bob',
  },
};

export default function ApiExplorerView({ client, logs, latestSimId, latestKeyId }) {
  const [method, setMethod] = useState('GET');
  const [path, setPath] = useState('/health');
  const [bodyText, setBodyText] = useState('');
  const [response, setResponse] = useState(null);
  const [status, setStatus] = useState(null);
  const [sending, setSending] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const selectEndpoint = (ep) => {
    setMethod(ep.method);
    let resolvedPath = ep.path;
    if (resolvedPath.includes('{id}') && resolvedPath.includes('simulation') && latestSimId) {
      resolvedPath = resolvedPath.replace('{id}', latestSimId);
    } else if (resolvedPath.includes('{id}') && resolvedPath.includes('keys') && latestKeyId) {
      resolvedPath = resolvedPath.replace('{id}', latestKeyId);
    } else if (resolvedPath.includes('{key_id}') && latestKeyId) {
      resolvedPath = resolvedPath.replace('{key_id}', latestKeyId);
    }
    setPath(resolvedPath);

    if (ep.method === 'POST') {
      const template = structuredClone(EXAMPLE_BODIES[ep.path] || {});
      if (template.simulation_id && latestSimId) template.simulation_id = latestSimId;
      if (template.key_id && latestKeyId) template.key_id = latestKeyId;
      setBodyText(JSON.stringify(template, null, 2));
    } else {
      setBodyText('');
    }
    setResponse(null);
    setStatus(null);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setSending(true);
    setResponse(null);
    setStatus(null);
    try {
      let parsedBody;
      if (method !== 'GET' && method !== 'DELETE' && bodyText.trim()) {
        parsedBody = JSON.parse(bodyText);
      }
      const res = await client.rawCall(method, path, parsedBody);
      setStatus(200);
      setResponse(res);
    } catch (err) {
      setStatus(err.status ?? 400);
      setResponse(err.apiError ? { error: err.apiError } : { error: { message: err.message } });
    } finally {
      setSending(false);
    }
  };

  const curlBase = client.baseUrl.startsWith('/') ? PROXY_TARGET_URL : client.baseUrl;
  const curlCmd =
    method === 'GET' || method === 'DELETE'
      ? `curl -s -X ${method} ${curlBase}${path}`
      : `curl -s -X ${method} ${curlBase}${path} -H 'content-type: application/json' -d '${bodyText.replace(/\n/g, ' ')}'`;

  const copyCurl = () => {
    navigator.clipboard?.writeText(curlCmd);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1400);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="lab-grid">
        <div className="panel" style={{ padding: 14 }}>
          <div className="section-header" style={{ marginBottom: 10 }}>
            <div>
              <h3 className="section-title">
                <Globe size={16} color="var(--cyan)" />
                README API Endpoints
              </h3>
              <p className="section-subtitle">Click any route to load it</p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {API_ENDPOINTS.map((ep, idx) => {
              const badgeColor =
                ep.method === 'GET'
                  ? 'var(--text-secondary)'
                  : ep.method === 'POST'
                    ? 'var(--accent)'
                    : 'var(--err)';
              return (
                <button
                  key={`${ep.method}-${ep.path}-${idx}`}
                  type="button"
                  onClick={() => selectEndpoint(ep)}
                  style={{
                    textAlign: 'left',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    padding: '8px 10px',
                    cursor: 'pointer',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        color: badgeColor,
                        minWidth: 46,
                      }}
                    >
                      {ep.method}
                    </span>
                    <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-primary)' }}>
                      {ep.path}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2, paddingLeft: 54 }}>
                    {ep.purpose}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <form className="panel" onSubmit={handleSend}>
            <div className="section-header">
              <div>
                <h3 className="section-title">
                  <Terminal size={16} color="var(--indigo)" />
                  Interactive Endpoint Console
                </h3>
                <p className="section-subtitle">
                  Target: <code className="mono">{client.mode === 'live' ? client.baseUrl : 'Local Browser Simulator'}</code>
                </p>
              </div>
              <button type="button" className="btn btn-sm" onClick={copyCurl}>
                {copiedCurl ? <Check size={12} /> : <Copy size={12} />}
                {copiedCurl ? 'Copied curl' : 'Copy curl'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <select
                className="select mono"
                style={{ width: 110 }}
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                type="text"
                className="input mono"
                value={path}
                onChange={(e) => setPath(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={sending}>
                <Send size={14} />
                {sending ? 'Sending...' : 'Send'}
              </button>
            </div>

            {method !== 'GET' && method !== 'DELETE' && (
              <div className="field">
                <label>JSON Request Body</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 130 }}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="{}"
                />
              </div>
            )}

            {response !== null && (
              <div style={{ marginTop: 12 }}>
                <div className="field-row">
                  <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Response</span>
                  <span
                    className={`badge ${status >= 200 && status < 300 ? 'badge-secure' : 'badge-insecure'}`}
                  >
                    HTTP {status}
                  </span>
                </div>
                <pre className="code-block" style={{ maxHeight: 340, overflowY: 'auto' }}>
                  {JSON.stringify(response, null, 2)}
                </pre>
              </div>
            )}
          </form>

          <div className="panel">
            <div className="section-header">
              <div>
                <h3 className="section-title">Live API Activity Log ({logs.length})</h3>
                <p className="section-subtitle">
                  Every request dispatched by the UI in either Live FastAPI or Local Simulator mode
                </p>
              </div>
              {logs.length > 0 && (
                <button type="button" className="btn btn-sm" onClick={() => client.clearLogs()}>
                  <Trash2 size={12} /> Clear
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No API calls recorded yet.</div>
            ) : (
              <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Mode</th>
                      <th>Method</th>
                      <th>Path</th>
                      <th>Status</th>
                      <th>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="mono" style={{ color: 'var(--text-muted)' }}>
                          {entry.timestamp}
                        </td>
                        <td>
                          <span className="badge badge-info">{entry.mode}</span>
                        </td>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          {entry.method}
                        </td>
                        <td className="mono">{entry.path}</td>
                        <td>
                          <span
                            className={`badge ${
                              entry.status >= 200 && entry.status < 300 ? 'badge-secure' : 'badge-insecure'
                            }`}
                          >
                            {entry.status || 'ERR'}
                          </span>
                        </td>
                        <td className="mono">{entry.durationMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
