import { localEngine } from './bb84LocalEngine.js';

export const PROXY_TARGET_URL = (
  import.meta.env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

function getProxyTargetLabel(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return parsed.port && parsed.port !== '8000' ? parsed.host : parsed.hostname;
  } catch {
    return targetUrl.replace(/^https?:\/\//, '');
  }
}

export const PROXY_TARGET_LABEL = getProxyTargetLabel(PROXY_TARGET_URL);

export const API_ENDPOINTS = [
  { method: 'GET', path: '/', purpose: 'Service info' },
  { method: 'GET', path: '/health', purpose: 'Liveness check' },
  { method: 'POST', path: '/api/simulation/run', purpose: 'Run a full session (BB84, analysis, key distillation)' },
  { method: 'GET', path: '/api/simulation', purpose: 'List stored simulations' },
  { method: 'GET', path: '/api/simulation/{id}', purpose: 'Fetch a stored simulation' },
  { method: 'DELETE', path: '/api/simulation/{id}', purpose: 'Delete a stored simulation' },
  { method: 'GET', path: '/api/attacks', purpose: 'Attack catalog' },
  { method: 'POST', path: '/api/attacks/validate', purpose: 'Check an attack configuration' },
  { method: 'POST', path: '/api/security/analyze', purpose: 'Analyze a stored simulation with optional overrides' },
  { method: 'POST', path: '/api/security/qber', purpose: 'QBER estimate with confidence bounds (sim or raw bits)' },
  { method: 'GET', path: '/api/security/thresholds', purpose: 'Abort threshold and confidence defaults' },
  { method: 'GET', path: '/api/security/keys/{key_id}/validation', purpose: 'Match and randomness checks for a stored key' },
  { method: 'POST', path: '/api/encryption/encrypt', purpose: 'Encrypt with a stored key' },
  { method: 'POST', path: '/api/encryption/decrypt', purpose: 'Decrypt with a stored key' },
  { method: 'GET', path: '/api/encryption/keys', purpose: 'List key metadata' },
  { method: 'GET', path: '/api/encryption/keys/{id}', purpose: 'Fetch key metadata' },
  { method: 'DELETE', path: '/api/encryption/keys/{id}', purpose: 'Delete a stored key' },
];

export class BB84Client {
  constructor() {
    this.mode = 'local'; // 'live' | 'local'
    this.baseUrl = '/remote-engine';
    this.logs = [];
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) fn(this.logs);
  }

  setMode(mode) {
    this.mode = mode;
  }

  setBaseUrl(url) {
    if (url === '/remote-engine') {
      this.baseUrl = '/remote-engine';
      return;
    }
    this.baseUrl = (url || '/remote-engine').replace(/\/+$/, '');
  }

  clearLogs() {
    this.logs = [];
    this._notify();
  }

  _recordLog(entry) {
    this.logs = [entry, ...this.logs].slice(0, 60);
    this._notify();
  }

  async _request(method, path, body, localHandler) {
    const started = performance.now();
    const id = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;

    if (this.mode === 'local') {
      try {
        const data = await localHandler();
        const durationMs = Math.round(performance.now() - started);
        this._recordLog({
          id,
          timestamp: new Date().toLocaleTimeString(),
          mode: 'local',
          method,
          path,
          status: 200,
          durationMs,
          requestBody: body ?? null,
          responseBody: data,
          error: null,
        });
        return data;
      } catch (err) {
        const durationMs = Math.round(performance.now() - started);
        const errPayload = err.payload || {
          error: { code: 'internal_error', message: err.message },
        };
        this._recordLog({
          id,
          timestamp: new Date().toLocaleTimeString(),
          mode: 'local',
          method,
          path,
          status: err.status || 422,
          durationMs,
          requestBody: body ?? null,
          responseBody: errPayload,
          error: errPayload.error,
        });
        const wrapped = new Error(errPayload.error?.message || err.message);
        wrapped.status = err.status || 422;
        wrapped.apiError = errPayload.error;
        throw wrapped;
      }
    }

    const url = `${this.baseUrl}${path}`;
    try {
      const res = await fetch(url, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      let parsed = null;
      const text = await res.text();
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text };
        }
      }

      const durationMs = Math.round(performance.now() - started);

      if (!res.ok) {
        const errObj = parsed?.error || {
          code: `http_${res.status}`,
          message: Array.isArray(parsed?.detail)
            ? parsed.detail.map((d) => `${(d.loc || []).join('.')}: ${d.msg}`).join('; ')
            : parsed?.detail || res.statusText || 'Request failed',
          details: Array.isArray(parsed?.detail) ? parsed.detail : undefined,
        };
        this._recordLog({
          id,
          timestamp: new Date().toLocaleTimeString(),
          mode: 'live',
          method,
          path,
          status: res.status,
          durationMs,
          requestBody: body ?? null,
          responseBody: parsed,
          error: errObj,
        });
        const wrapped = new Error(errObj.message);
        wrapped.status = res.status;
        wrapped.apiError = errObj;
        throw wrapped;
      }

      this._recordLog({
        id,
        timestamp: new Date().toLocaleTimeString(),
        mode: 'live',
        method,
        path,
        status: res.status,
        durationMs,
        requestBody: body ?? null,
        responseBody: parsed,
        error: null,
      });
      return parsed;
    } catch (err) {
      if (err.apiError) throw err;
      const durationMs = Math.round(performance.now() - started);
      const netErr = {
        code: 'network_error',
        message: `Unable to reach ${url}. Use Proxy (${PROXY_TARGET_LABEL}) to avoid CORS blocks, or verify the server is running.`,
      };
      this._recordLog({
        id,
        timestamp: new Date().toLocaleTimeString(),
        mode: 'live',
        method,
        path,
        status: 0,
        durationMs,
        requestBody: body ?? null,
        responseBody: { error: netErr },
        error: netErr,
      });
      const wrapped = new Error(netErr.message);
      wrapped.status = 0;
      wrapped.apiError = netErr;
      throw wrapped;
    }
  }

  getInfo() {
    return this._request('GET', '/', undefined, () => localEngine.getHealth());
  }

  getHealth() {
    return this._request('GET', '/health', undefined, () => localEngine.getHealth());
  }

  runSimulation(payload) {
    return this._request('POST', '/api/simulation/run', payload, () =>
      localEngine.runSimulation(payload)
    );
  }

  listSimulations() {
    return this._request('GET', '/api/simulation', undefined, () =>
      localEngine.listSimulations()
    );
  }

  getSimulation(id) {
    return this._request('GET', `/api/simulation/${encodeURIComponent(id)}`, undefined, () =>
      localEngine.getSimulation(id)
    );
  }

  deleteSimulation(id) {
    return this._request('DELETE', `/api/simulation/${encodeURIComponent(id)}`, undefined, () =>
      localEngine.deleteSimulation(id)
    );
  }

  getAttacks() {
    return this._request('GET', '/api/attacks', undefined, () => localEngine.getAttacksCatalog());
  }

  validateAttack(attackConfig) {
    return this._request('POST', '/api/attacks/validate', attackConfig, () =>
      localEngine.validateAttack(attackConfig)
    );
  }

  analyzeSimulation(payload) {
    return this._request('POST', '/api/security/analyze', payload, () =>
      localEngine.analyzeSimulation(payload)
    );
  }

  estimateQber(payload) {
    return this._request('POST', '/api/security/qber', payload, () =>
      localEngine.computeQber(payload)
    );
  }

  getThresholds() {
    return this._request('GET', '/api/security/thresholds', undefined, () =>
      localEngine.getThresholds()
    );
  }

  getKeyValidation(keyId) {
    return this._request(
      'GET',
      `/api/security/keys/${encodeURIComponent(keyId)}/validation`,
      undefined,
      () => localEngine.getKeyValidation(keyId)
    );
  }

  encrypt(payload) {
    return this._request('POST', '/api/encryption/encrypt', payload, () =>
      localEngine.encrypt(payload)
    );
  }

  decrypt(payload) {
    return this._request('POST', '/api/encryption/decrypt', payload, () =>
      localEngine.decrypt(payload)
    );
  }

  listKeys() {
    return this._request('GET', '/api/encryption/keys', undefined, () =>
      localEngine.listKeys()
    );
  }

  getKeyMetadata(id) {
    return this._request('GET', `/api/encryption/keys/${encodeURIComponent(id)}`, undefined, () =>
      localEngine.getKeyMetadata(id)
    );
  }

  deleteKey(id) {
    return this._request('DELETE', `/api/encryption/keys/${encodeURIComponent(id)}`, undefined, () =>
      localEngine.deleteKey(id)
    );
  }

  rawCall(method, path, body) {
    return this._request(method, path, body, () => {
      if (method === 'GET' && path === '/') return localEngine.getHealth();
      if (method === 'GET' && path === '/health') return localEngine.getHealth();
      if (method === 'POST' && path === '/api/simulation/run') return localEngine.runSimulation(body || {});
      if (method === 'GET' && path === '/api/simulation') return localEngine.listSimulations();
      if (method === 'GET' && path.startsWith('/api/simulation/')) {
        return localEngine.getSimulation(decodeURIComponent(path.replace('/api/simulation/', '')));
      }
      if (method === 'DELETE' && path.startsWith('/api/simulation/')) {
        return localEngine.deleteSimulation(decodeURIComponent(path.replace('/api/simulation/', '')));
      }
      if (method === 'GET' && path === '/api/attacks') return localEngine.getAttacksCatalog();
      if (method === 'POST' && path === '/api/attacks/validate') {
        return localEngine.validateAttack(body || {});
      }
      if (method === 'POST' && path === '/api/security/analyze') {
        return localEngine.analyzeSimulation(body || {});
      }
      if (method === 'POST' && path === '/api/security/qber') {
        return localEngine.computeQber(body || {});
      }
      if (method === 'GET' && path === '/api/security/thresholds') {
        return localEngine.getThresholds();
      }
      if (method === 'GET' && path.match(/^\/api\/security\/keys\/(.+)\/validation$/)) {
        const m = path.match(/^\/api\/security\/keys\/(.+)\/validation$/);
        return localEngine.getKeyValidation(decodeURIComponent(m[1]));
      }
      if (method === 'POST' && path === '/api/encryption/encrypt') return localEngine.encrypt(body || {});
      if (method === 'POST' && path === '/api/encryption/decrypt') return localEngine.decrypt(body || {});
      if (method === 'GET' && path === '/api/encryption/keys') return localEngine.listKeys();
      if (method === 'GET' && path.startsWith('/api/encryption/keys/')) {
        return localEngine.getKeyMetadata(decodeURIComponent(path.replace('/api/encryption/keys/', '')));
      }
      if (method === 'DELETE' && path.startsWith('/api/encryption/keys/')) {
        return localEngine.deleteKey(decodeURIComponent(path.replace('/api/encryption/keys/', '')));
      }
      throw localEngine._makeError(404, 'not_found', `No route matches ${method} ${path}`);
    });
  }
}

export const bb84Client = new BB84Client();
