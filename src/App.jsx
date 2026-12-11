import React, { useEffect, useState, useCallback } from 'react';
import {
  Atom,
  FlaskConical,
  ShieldCheck,
  KeyRound,
  Terminal,
  Server,
  Cpu,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import { bb84Client, PROXY_TARGET_LABEL, PROXY_TARGET_URL } from './services/bb84ApiClient.js';
import SimulationLab from './components/SimulationLab.jsx';
import SimulationResultPage from './components/SimulationResultPage.jsx';
import SecurityAnalyzerView from './components/SecurityAnalyzerView.jsx';
import KeyVaultCryptoView from './components/KeyVaultCryptoView.jsx';
import ApiExplorerView from './components/ApiExplorerView.jsx';

function parseHashRoute() {
  const raw = window.location.hash || '#/';
  const cleaned = raw.replace(/^#/, '');
  if (cleaned.startsWith('/simulations/')) {
    const simId = decodeURIComponent(cleaned.slice('/simulations/'.length));
    return { tab: 'results', simId };
  }
  if (cleaned === '/simulations') return { tab: 'results', simId: '' };
  if (cleaned === '/security') return { tab: 'security', simId: '' };
  if (cleaned === '/crypto') return { tab: 'crypto', simId: '' };
  if (cleaned === '/api') return { tab: 'api', simId: '' };
  return { tab: 'simulation', simId: '' };
}

export default function App() {
  const initialRoute = parseHashRoute();
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [routeSimId, setRouteSimId] = useState(initialRoute.simId);

  const [mode, setMode] = useState('local'); // 'local' | 'live'
  const [baseUrl, setBaseUrl] = useState('/remote-engine');
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const [simulations, setSimulations] = useState([]);
  const [activeSimulation, setActiveSimulation] = useState(null);
  const [keys, setKeys] = useState([]);
  const [selectedKeyId, setSelectedKeyId] = useState('');
  const [logs, setLogs] = useState([]);

  const navigate = useCallback((tab, simId = '') => {
    setActiveTab(tab);
    if (tab === 'results') {
      const targetId = simId || '';
      setRouteSimId(targetId);
      window.location.hash = targetId
        ? `#/simulations/${encodeURIComponent(targetId)}`
        : '#/simulations';
    } else if (tab === 'simulation') {
      window.location.hash = '#/';
    } else {
      window.location.hash = `#/${tab}`;
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveTab(parsed.tab);
      if (parsed.simId) setRouteSimId(parsed.simId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsub = bb84Client.subscribe((nextLogs) => setLogs([...nextLogs]));
    return unsub;
  }, []);

  const refreshState = useCallback(async () => {
    setHealthError(null);
    try {
      const [h, simsRes, keysRes] = await Promise.all([
        bb84Client.getHealth(),
        bb84Client.listSimulations().catch(() => ({ simulations: [] })),
        bb84Client.listKeys().catch(() => ({ keys: [] })),
      ]);
      setHealth(h);
      setSimulations(simsRes.simulations || []);
      setKeys(keysRes.keys || []);
    } catch (err) {
      setHealth(null);
      setHealthError(err.message);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    bb84Client.setMode(mode);
    bb84Client.setBaseUrl(baseUrl);

    async function syncInitial() {
      if (mode === 'local' && simulations.length === 0 && !activeSimulation) {
        try {
          const sim = await bb84Client.runSimulation({
            num_qubits: 60000,
            seed: 1,
            channel: { fiber_length_km: 5, noise: [{ type: 'depolarizing', qber: 0.02 }] },
          });
          if (!cancelled) {
            setActiveSimulation(sim);
            if (!routeSimId) setRouteSimId(sim.simulation_id);
            if (sim.key?.key_id) setSelectedKeyId(sim.key.key_id);
          }
        } catch {
          // ignore initial seed error
        }
      }
      if (!cancelled) {
        await refreshState();
      }
    }

    syncInitial();
    return () => {
      cancelled = true;
    };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleModeSwitch = (nextMode) => {
    bb84Client.setMode(nextMode);
    bb84Client.setBaseUrl(baseUrl);
    setMode(nextMode);
    setActiveSimulation(null);
    setSimulations([]);
    setKeys([]);
    setSelectedKeyId('');
    setRouteSimId('');
    navigate('simulation');
  };

  const handleApplyUrl = () => {
    bb84Client.setBaseUrl(baseUrl);
    refreshState();
  };

  const handleSimulationCreated = async (sim) => {
    setActiveSimulation(sim);
    if (sim?.key?.key_id) {
      setSelectedKeyId(sim.key.key_id);
    }
    await refreshState();
    if (sim?.simulation_id) {
      navigate('results', sim.simulation_id);
    }
  };

  const handleSelectSimulation = async (id, preloadedSim = null) => {
    if (!id) return;
    if (preloadedSim) {
      setActiveSimulation(preloadedSim);
      if (preloadedSim?.key?.key_id) setSelectedKeyId(preloadedSim.key.key_id);
      return;
    }
    try {
      const full = await bb84Client.getSimulation(id);
      setActiveSimulation(full);
      if (full?.key?.key_id) setSelectedKeyId(full.key.key_id);
    } catch {
      // handled in client log
    }
  };

  const handleOpenSimulationResult = async (id) => {
    navigate('results', id);
    await handleSelectSimulation(id);
  };

  const handleDeleteSimulation = async (id) => {
    await bb84Client.deleteSimulation(id);
    if (activeSimulation?.simulation_id === id) {
      setActiveSimulation(null);
    }
    if (routeSimId === id) {
      setRouteSimId('');
      if (activeTab === 'results') navigate('simulation');
    }
    await refreshState();
  };

  const handleDeleteKey = async (id) => {
    await bb84Client.deleteKey(id);
    if (selectedKeyId === id) setSelectedKeyId('');
    await refreshState();
  };

  const effectiveResultId =
    routeSimId || activeSimulation?.simulation_id || simulations[0]?.simulation_id || '';

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Atom size={22} />
          </div>
          <div>
            <h1>BB84 Quantum Key Distribution</h1>
            <p>Interactive Link Simulator & Security Testing Engine</p>
          </div>
        </div>

        <div className="connection-controls">
          <div className="mode-switch" role="group" aria-label="Engine execution mode">
            <button
              type="button"
              className={`mode-btn ${mode === 'local' ? 'active' : ''}`}
              onClick={() => handleModeSwitch('local')}
            >
              <Cpu size={14} /> Local Simulator
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === 'live' ? 'active' : ''}`}
              onClick={() => handleModeSwitch('live')}
            >
              <Server size={14} /> Live FastAPI
            </button>
          </div>

          {mode === 'live' && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="url-input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="/remote-engine"
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setBaseUrl('/remote-engine');
                  bb84Client.setBaseUrl('/remote-engine');
                  refreshState();
                }}
              >
                Proxy ({PROXY_TARGET_LABEL})
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setBaseUrl(PROXY_TARGET_URL);
                  bb84Client.setBaseUrl(PROXY_TARGET_URL);
                  refreshState();
                }}
              >
                Direct
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleApplyUrl}>
                <RefreshCw size={13} /> Connect
              </button>
            </div>
          )}

          {health ? (
            <span className="badge badge-secure" title="GET /health OK">
              <Wifi size={12} /> {mode === 'live' ? 'FastAPI Online' : 'Local Engine'}
            </span>
          ) : (
            <span className="badge badge-insecure" title={healthError || 'Offline'}>
              <WifiOff size={12} /> Offline
            </span>
          )}
        </div>
      </header>

      {mode === 'live' && healthError && (
        <div className="alert-warning" style={{ marginBottom: 16 }}>
          <Server size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>FastAPI server not reachable via {baseUrl}:</strong> {healthError}
            <div style={{ fontSize: '0.76rem', marginTop: 3 }}>
              Use <strong>Proxy ({PROXY_TARGET_LABEL})</strong> if <code className="mono">BB84_CORS_ORIGINS</code> is empty.
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="nav-tabs" aria-label="Workspace views">
        <button
          type="button"
          className={`nav-tab ${activeTab === 'simulation' || activeTab === 'results' ? 'active' : ''}`}
          onClick={() => navigate('simulation')}
        >
          <FlaskConical size={16} />
          Overview
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => navigate('security')}
        >
          <ShieldCheck size={16} />
          Security & QBER
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'crypto' ? 'active' : ''}`}
          onClick={() => navigate('crypto')}
        >
          <KeyRound size={16} />
          Key Vault & AES-GCM ({keys.length})
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'api' ? 'active' : ''}`}
          onClick={() => navigate('api')}
        >
          <Terminal size={16} />
          API Explorer ({logs.length})
        </button>
      </nav>

      {/* Active Page */}
      <main>
        {activeTab === 'simulation' && (
          <SimulationLab
            client={bb84Client}
            simulations={simulations}
            onSimulationCreated={handleSimulationCreated}
            onOpenSimulationResult={handleOpenSimulationResult}
            onDeleteSimulation={handleDeleteSimulation}
          />
        )}

        {activeTab === 'results' && (
          <SimulationResultPage
            client={bb84Client}
            simulationId={effectiveResultId}
            simulations={simulations}
            activeSimulation={activeSimulation}
            onSelectSimulation={(id, preloaded) => {
              navigate('results', id);
              if (!preloaded) {
                handleSelectSimulation(id);
              } else {
                handleSelectSimulation(id, preloaded);
              }
            }}
            onDeleteSimulation={handleDeleteSimulation}
            onBackToOverview={() => navigate('simulation')}
            onNavigateToCrypto={(keyId) => {
              if (keyId) setSelectedKeyId(keyId);
              navigate('crypto');
            }}
            onNavigateToSecurity={(simId) => {
              if (simId) handleSelectSimulation(simId);
              navigate('security');
            }}
          />
        )}

        {activeTab === 'security' && (
          <SecurityAnalyzerView
            client={bb84Client}
            simulations={simulations}
            selectedSimId={effectiveResultId}
            activeSimulation={activeSimulation}
            onSelectSimId={(id) => {
              setRouteSimId(id);
              handleSelectSimulation(id);
            }}
          />
        )}

        {activeTab === 'crypto' && (
          <KeyVaultCryptoView
            client={bb84Client}
            keys={keys}
            selectedKeyId={selectedKeyId || keys[0]?.key_id || ''}
            onSelectKeyId={setSelectedKeyId}
            onRefreshKeys={refreshState}
            onDeleteKey={handleDeleteKey}
          />
        )}

        {activeTab === 'api' && (
          <ApiExplorerView
            client={bb84Client}
            logs={logs}
            latestSimId={effectiveResultId}
            latestKeyId={selectedKeyId || keys[0]?.key_id || ''}
          />
        )}
      </main>
    </div>
  );
}
