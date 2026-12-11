import React, { useState } from 'react';
import {
  KeyRound,
  Lock,
  Unlock,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  Copy,
  Check,
  Shield,
} from 'lucide-react';

export default function KeyVaultCryptoView({
  client,
  keys,
  selectedKeyId,
  onSelectKeyId,
  onRefreshKeys,
  onDeleteKey,
}) {
  const [validationResult, setValidationResult] = useState(null);
  const [validatingKey, setValidatingKey] = useState(false);

  // Encrypt form
  const [plaintext, setPlaintext] = useState('hello quantum world — top secret telemetry');
  const [encContext, setEncContext] = useState('session-1');
  const [encAad, setEncAad] = useState('');
  const [encParty, setEncParty] = useState('alice');
  const [encrypting, setEncrypting] = useState(false);
  const [encryptedPayload, setEncryptedPayload] = useState(null);

  // Decrypt form
  const [decMessageText, setDecMessageText] = useState('');
  const [decSalt, setDecSalt] = useState('');
  const [decContext, setDecContext] = useState('session-1');
  const [decParty, setDecParty] = useState('bob');
  const [decrypting, setDecrypting] = useState(false);
  const [decryptedResult, setDecryptedResult] = useState(null);

  const [error, setError] = useState(null);
  const [copiedField, setCopiedField] = useState(null);

  const handleValidateKey = async (keyId) => {
    onSelectKeyId(keyId);
    setValidatingKey(true);
    setError(null);
    try {
      const res = await client.getKeyValidation(keyId);
      setValidationResult(res);
    } catch (err) {
      setError(err.apiError || { code: 'error', message: err.message });
    } finally {
      setValidatingKey(false);
    }
  };

  const handleEncrypt = async (e) => {
    e.preventDefault();
    if (!selectedKeyId) {
      setError({ code: 'invalid_request', message: 'Select a distilled key ID first.' });
      return;
    }
    setEncrypting(true);
    setError(null);
    setDecryptedResult(null);
    try {
      const res = await client.encrypt({
        key_id: selectedKeyId,
        plaintext,
        associated_data: encAad,
        context: encContext,
        party: encParty,
      });
      setEncryptedPayload(res);
      setDecMessageText(JSON.stringify(res.message, null, 2));
      setDecSalt(res.salt || '');
      setDecContext(encContext);
      setDecParty(encParty === 'alice' ? 'bob' : 'alice');
    } catch (err) {
      setError(err.apiError || { code: 'error', message: err.message });
    } finally {
      setEncrypting(false);
    }
  };

  const handleDecrypt = async (e) => {
    e.preventDefault();
    if (!selectedKeyId) {
      setError({ code: 'invalid_request', message: 'Select a key ID first.' });
      return;
    }
    setDecrypting(true);
    setError(null);
    setDecryptedResult(null);
    try {
      const parsedMsg = JSON.parse(decMessageText);
      const res = await client.decrypt({
        key_id: selectedKeyId,
        message: parsedMsg,
        salt: decSalt,
        context: decContext,
        party: decParty,
      });
      setDecryptedResult(res);
    } catch (err) {
      setError(err.apiError || { code: 'decryption_failed', message: err.message });
    } finally {
      setDecrypting(false);
    }
  };

  const handleTamperContext = () => {
    setDecContext((prev) => `${prev}-tampered`);
  };

  const copyText = (label, txt) => {
    navigator.clipboard?.writeText(txt);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1500);
  };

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

      {/* Key Vault Table */}
      <div className="panel">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <KeyRound size={16} color="var(--emerald)" />
              Stored Quantum Key Vault ({keys.length})
            </h3>
            <p className="section-subtitle">
              Key bits never leave the server — responses expose only <code className="mono">key_id</code>, lengths, and validation checks (<code className="mono">GET /api/encryption/keys</code>).
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onRefreshKeys}>
            Refresh Vault
          </button>
        </div>

        {keys.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', padding: '10px 0' }}>
            No keys stored yet. Run a secure simulation in Simulation Lab to distill a key.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Key ID</th>
                  <th>Final Length</th>
                  <th>Raw Sifted</th>
                  <th>Leaked Bits</th>
                  <th>Key Rate</th>
                  <th>Security Bits</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => {
                  const isSelected = selectedKeyId === k.key_id;
                  return (
                    <tr
                      key={k.key_id}
                      style={{
                        background: isSelected ? '#ecfdf5' : undefined,
                      }}
                    >
                      <td className="mono" style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                        {k.key_id}
                      </td>
                      <td className="mono">{(k.final_key_length ?? 0).toLocaleString()} b</td>
                      <td className="mono">{(k.raw_key_length ?? 0).toLocaleString()} b</td>
                      <td className="mono">{(k.leaked_bits ?? 0).toLocaleString()} b</td>
                      <td className="mono">{((k.secret_key_rate ?? 0) * 100).toFixed(2)}%</td>
                      <td className="mono">{k.security_level_bits ?? 256} b</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                            onClick={() => onSelectKeyId(k.key_id)}
                          >
                            {isSelected ? 'Selected' : 'Use Key'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleValidateKey(k.key_id)}
                            disabled={validatingKey}
                          >
                            <Shield size={12} /> Validate
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onDeleteKey(k.key_id)}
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

        {validationResult && (
          <div className="card" style={{ marginTop: 14, background: 'var(--bg-input)' }}>
            <div className="section-header" style={{ marginBottom: 8 }}>
              <span className="section-title" style={{ fontSize: '0.86rem' }}>
                <CheckCircle2 size={15} color="var(--emerald)" />
                Key Validation Report (<code className="mono">{validationResult.key_id}</code>)
              </span>
              <span className={`badge ${validationResult.valid ? 'badge-secure' : 'badge-insecure'}`}>
                {validationResult.valid ? 'VALID' : 'INVALID'}
              </span>
            </div>
            <div className="kpi-grid" style={{ marginBottom: 10 }}>
              <div className="kpi-tile">
                <div className="kpi-label">Alice / Bob Match</div>
                <div className="kpi-val" style={{ fontSize: '0.95rem', color: validationResult.keys_match ? 'var(--emerald)' : 'var(--rose)' }}>
                  {validationResult.keys_match ? 'Matched' : `${validationResult.num_mismatches} mismatches`}
                </div>
                <div className="kpi-sub">
                  {validationResult.alice_length} / {validationResult.bob_length} bits
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Monobit p-value</div>
                <div className="kpi-val" style={{ fontSize: '0.95rem' }}>
                  {validationResult.monobit_p_value ?? '—'}
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Runs p-value</div>
                <div className="kpi-val" style={{ fontSize: '0.95rem' }}>
                  {validationResult.runs_p_value ?? '—'}
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Randomness Check</div>
                <div className="kpi-val" style={{ fontSize: '0.95rem', color: validationResult.randomness_ok ? 'var(--emerald)' : 'var(--amber)' }}>
                  {validationResult.randomness_ok ? 'Passed' : 'Check'}
                </div>
              </div>
            </div>
            <pre className="code-block">{JSON.stringify(validationResult, null, 2)}</pre>
          </div>
        )}
      </div>

      {/* Encrypt & Decrypt Workbench */}
      <div className="two-col">
        {/* Encrypt */}
        <form className="panel" onSubmit={handleEncrypt}>
          <div className="section-header">
            <div>
              <h3 className="section-title">
                <Lock size={16} color="var(--cyan)" />
                HKDF-SHA256 + AES-256-GCM Encrypt
              </h3>
              <p className="section-subtitle">
                <code className="mono">POST /api/encryption/encrypt</code>
              </p>
            </div>
          </div>

          <div className="two-col" style={{ gap: 10 }}>
            <div className="field">
              <label>Key ID</label>
              <select
                className="select mono"
                value={selectedKeyId || ''}
                onChange={(e) => onSelectKeyId(e.target.value)}
              >
                <option value="">-- Select a stored key --</option>
                {keys.map((k) => (
                  <option key={k.key_id} value={k.key_id}>
                    {k.key_id} ({k.final_key_length} bits)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Party Copy</label>
              <select
                className="select mono"
                value={encParty}
                onChange={(e) => setEncParty(e.target.value)}
              >
                <option value="alice">alice</option>
                <option value="bob">bob</option>
              </select>
            </div>
          </div>

          <div className="two-col" style={{ gap: 10 }}>
            <div className="field">
              <label>HKDF Context</label>
              <input
                type="text"
                className="input mono"
                value={encContext}
                onChange={(e) => setEncContext(e.target.value)}
                placeholder="session-1"
              />
            </div>

            <div className="field">
              <label>Associated Data (AAD, optional)</label>
              <input
                type="text"
                className="input mono"
                value={encAad}
                onChange={(e) => setEncAad(e.target.value)}
                placeholder="header-metadata"
              />
            </div>
          </div>

          <div className="field">
            <label>Plaintext Message</label>
            <textarea
              className="textarea"
              value={plaintext}
              onChange={(e) => setPlaintext(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={encrypting || !selectedKeyId}>
            <Lock size={14} />
            {encrypting ? 'Encrypting...' : 'Encrypt with Quantum Key'}
          </button>

          {encryptedPayload && (
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="field-row">
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  Salt & Ciphertext Output ({encryptedPayload.security_level_bits}-bit security)
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => copyText('enc', JSON.stringify(encryptedPayload, null, 2))}
                >
                  {copiedField === 'enc' ? <Check size={12} /> : <Copy size={12} />}
                  {copiedField === 'enc' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="code-block">{JSON.stringify(encryptedPayload, null, 2)}</pre>
            </div>
          )}
        </form>

        {/* Decrypt */}
        <form className="panel" onSubmit={handleDecrypt}>
          <div className="section-header">
            <div>
              <h3 className="section-title">
                <Unlock size={16} color="var(--emerald)" />
                Authenticated AES-256-GCM Decrypt
              </h3>
              <p className="section-subtitle">
                <code className="mono">POST /api/encryption/decrypt</code>
              </p>
            </div>
            {decMessageText && (
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={handleTamperContext}
                title="Modify context to test AEAD tag rejection (400 decryption_failed)"
              >
                Simulate Tamper
              </button>
            )}
          </div>

          <div className="two-col" style={{ gap: 10 }}>
            <div className="field">
              <label>Key ID</label>
              <input
                type="text"
                className="input mono"
                value={selectedKeyId || ''}
                onChange={(e) => onSelectKeyId(e.target.value)}
                placeholder="key-..."
              />
            </div>

            <div className="field">
              <label>Decrypting Party</label>
              <select
                className="select mono"
                value={decParty}
                onChange={(e) => setDecParty(e.target.value)}
              >
                <option value="bob">bob</option>
                <option value="alice">alice</option>
              </select>
            </div>
          </div>

          <div className="two-col" style={{ gap: 10 }}>
            <div className="field">
              <label>HKDF Context (must match)</label>
              <input
                type="text"
                className="input mono"
                value={decContext}
                onChange={(e) => setDecContext(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Salt (Base64)</label>
              <input
                type="text"
                className="input mono"
                value={decSalt}
                onChange={(e) => setDecSalt(e.target.value)}
                placeholder="Base64 salt"
              />
            </div>
          </div>

          <div className="field">
            <label>Encrypted Message JSON (nonce, ciphertext, associated_data)</label>
            <textarea
              className="textarea"
              value={decMessageText}
              onChange={(e) => setDecMessageText(e.target.value)}
              placeholder='{"nonce": "...", "ciphertext": "...", "associated_data": ""}'
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={decrypting || !selectedKeyId || !decMessageText}>
            <Unlock size={14} />
            {decrypting ? 'Decrypting & Verifying Tag...' : 'Decrypt & Verify'}
          </button>

          {decryptedResult && (
            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 6,
                background: 'var(--emerald-soft)',
                border: '1px solid #86efac',
              }}
            >
              <div style={{ fontSize: '0.76rem', color: 'var(--emerald)', fontWeight: 700, marginBottom: 4 }}>
                AES-GCM Tag Verified ({decryptedResult.party}) · Decrypted Plaintext:
              </div>
              <div className="mono" style={{ color: 'var(--text-primary)', fontSize: '0.86rem', wordBreak: 'break-word' }}>
                {decryptedResult.plaintext}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
