# BB84 Security Testing Engine — Interactive Frontend

An interactive ReactJS + Vite web interface for the **BB84 Quantum Key Distribution (QKD) Security Testing Engine**. It lets you configure quantum optical links, inject eavesdropping attacks, inspect QBER statistical confidence bounds, distill secret keys via Cascade and Toeplitz privacy amplification, and test HKDF-SHA256 + AES-256-GCM encryption.

The frontend works in **two execution modes**:
1. **Local Simulator** (runs reproducibly inside your browser using seeded physics + Web Crypto `crypto.subtle` — no backend required).
2. **Live FastAPI** (connects to the Python FastAPI BB84 engine over HTTP or through the built-in Vite dev proxy to avoid CORS blocks).

---

## Table of Contents

- [Quick Start](#quick-start)
- [Connecting to the FastAPI Backend](#connecting-to-the-fastapi-backend)
- [Application Walkthrough](#application-walkthrough)
  - [1. Overview (`#/`)](#1-overview-)
  - [2. Simulation Results Page (`#/simulations/<simulation_id>`)](#2-simulation-results-page-simulationssimulation_id)
  - [3. Technical Details & Analysis Modal](#3-technical-details--analysis-modal)
  - [4. Security & QBER (`#/security`)](#4-security--qber-security)
  - [5. Key Vault & AES-GCM (`#/crypto`)](#5-key-vault--aes-gcm-crypto)
  - [6. API Explorer (`#/api`)](#6-api-explorer-api)
- [Preset Scenarios](#preset-scenarios)
- [API Endpoints Covered](#api-endpoints-covered)
- [Project Structure](#project-structure)
- [Available Scripts](#available-scripts)
- [Troubleshooting](#troubleshooting)

---

## Quick Start

### Prerequisites

- **Node.js** (v18+ recommended; tested with Node `v24.12.0` and npm `11.6.2`)

### Install & Run

```bash
cd bb84-frontend
npm install
npm run dev
```

Vite starts with `server: { host: true, port: 5173 }`, so you can open the app at:

- **http://127.0.0.1:5173/** (recommended on Windows)
- **http://localhost:5173/**

---

## Connecting to the FastAPI Backend

By default, the top bar starts in **Local Simulator** mode. To connect to a running BB84 FastAPI server:

1. Start the backend engine on its host machine so it listens on all network interfaces (if running on another laptop on your LAN, such as `192.168.29.126`):
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. In the top bar of the web UI, switch from **Local Simulator** to **Live FastAPI**.
3. Choose how to connect:
   - **Proxy (`192.168.29.126`) / `/remote-engine` (recommended):** Routes requests through Vite's built-in proxy configured in `vite.config.js` (`http://192.168.29.126:8000`). This works even when `BB84_CORS_ORIGINS` is empty on the backend.
   - **Direct (`http://192.168.29.126:8000`):** Sends browser `fetch()` calls straight to the backend. Requires `BB84_CORS_ORIGINS` on the server to include your frontend origin (e.g., `http://127.0.0.1:5173`).
4. Click **Connect**. The status pill turns green (**FastAPI Online**) once `GET /health` succeeds.

> **Changing the remote IP:** Update the `target` URL inside `vite.config.js` under `server.proxy['/remote-engine']` if your backend runs on a different IP or port.

---

## Application Walkthrough

### 1. Overview (`#/`)

The front page focuses on configuring simulations, previewing the network link, and browsing past runs:

- **Scenarios Bar:** One-click presets matching the BB84 test cases (Honest Link, Full Eve, Partial 20% Eve, Two Sequential Eves, Tiny Sample).
- **Simulation Parameters (Primary):**
  - **Number of Qubits:** `1` – `1,000,000` (slider + numeric input).
  - **Fiber Length (km):** Optical attenuation distance (`0` – `80` km).
  - **Channel Noise Models:** Add and stack noise models (`depolarizing`, `bit_flip`, `phase_flip`, `misalignment`, `pauli`, `none`).
  - **Eavesdroppers (Intercept-Resend):** Add 0, 1, or multiple Eve nodes, each with an `interception_probability` (`0%` – `100%`).
  - **Reproducibility Seed:** Optional integer seed for deterministic, repeatable runs.
- **Advanced Options (Collapsible):**
  - `QBER Sample Fraction` (`sample_fraction`, `2%` – `50%`).
  - Optical channel physics (`attenuation_db_per_km`, `detector_efficiency`, `dark_count_prob`).
  - Attack `basis_bias` and inline **Validate Attacks** (`POST /api/attacks/validate`).
  - Analyzer overrides (`abort_threshold`, `confidence`, `expected_noise_qber`).
  - **Distill Key (Cascade + Toeplitz)** toggle (`generate_key`) and **Inspect Request JSON / curl** viewer.
- **Configured Quantum Network Topology:** Icon-based visual representation of `Alice → Optical Fiber / Eve → Bob → AES-256 Key`.
- **Simulation History:** Minimal list of previous runs showing each `simulation_id`, status badge (`secure`, `inconclusive`, `insecure`), and delete button. Click any row to open its results page.

### 2. Simulation Results Page (`#/simulations/<simulation_id>`)

Running a simulation or clicking a run in Simulation History opens a dedicated page keyed by `simulation_id`:

- **Header:** Navigation back to Overview, active `simulation_id` badge, Simulation ID switcher dropdown, **Technical Details & Analysis** button, **Re-Analyze**, and **Delete**.
- **Quantum Link Topology Infographic:** Updated with measured qubit counts, Eve interception counts, and final key status.
- **Essential Key Metrics:**
  - **Observed QBER** (with `num_errors / sample_size`)
  - **Est. Eve Fraction** (`estimated_interception_fraction`, inverted from excess `p/4` QBER)
  - **Upper QBER Bound** (compared against the `11%` abort limit)
  - **Final Key Bits** (distilled bit length or `0 (Aborted)`)
- **Summary Cards:**
  - **Channel Security:** Status verdict, QBER bar with `11%` abort marker, and `Eavesdropping Suspected` indicator when applicable.
  - **Quantum Link Yield:** Photon detection percentage and `Detected → Sifted → Final Key` counts.
- **Secret Key Output (Bottom Panel):** Displays the distilled `key_id`, key length, and a large **Encrypt Message** button to jump directly to AES-256-GCM encryption with that key pre-selected.

### 3. Technical Details & Analysis Modal

Click **Technical Details & Analysis** (or **View Technical Details & Analysis**) on the results page to open a modal containing:

- **Technical KPIs:** `Detection Rate`, `Sifting Ratio`, `Ground Truth QBER`, and `Expected Noise / Attack QBER`.
- **QBER & Statistical Confidence Bounds Chart:** SVG confidence interval plot showing observed QBER, `[ci_low, ci_high]`, `upper_bound`, expected noise baseline, `11%` abort threshold, and decision reasons.
- **Cascade & Privacy Amplification Bit Budget:** Visual bar breakdown of sent qubits → detected photons → sifted bits → post-sample bits → Cascade + 64-bit tag leaked bits → final distilled key.
- **Eavesdropper Attack Telemetry:** Per-attacker interception counts, rates, and Eve's reliable knowledge fraction.
- **Qubit Polarization & Sifting Matrix:** Bit-by-bit inspection of the first 28 qubits (`|0⟩`, `|1⟩`, `|+⟩`, `|-⟩`, Eve basis, channel outcome, Bob basis, sifting outcome) in Local Simulator mode.
- **Raw JSON Viewer:** Full JSON response payload from `POST /api/simulation/run` or `GET /api/simulation/{id}`.

### 4. Security & QBER (`#/security`)

- **Security Thresholds (`GET /api/security/thresholds`):** View the server's `abort_threshold` (`11%`) and `default_confidence` (`99%`).
- **Attack Catalog (`GET /api/attacks`):** Inspect available attacks and their parameters.
- **Re-Analyze Stored Simulation (`POST /api/security/analyze`):** Pick any stored `simulation_id` and test custom `abort_threshold`, `confidence`, and `expected_noise_qber` overrides.
- **Standalone QBER Estimator (`POST /api/security/qber`):** Estimate QBER and confidence bounds from a stored simulation or by comparing two raw binary strings (`alice_sample` and `bob_sample`) with a bit-by-bit XOR mismatch viewer.

### 5. Key Vault & AES-GCM (`#/crypto`)

Key bits never leave the server; all operations reference keys strictly by `key_id`:

- **Stored Quantum Key Vault (`GET /api/encryption/keys`, `DELETE /api/encryption/keys/{id}`):** View final key length, raw sifted length, leaked bits, secret key rate, and security level bits.
- **Key Validation (`GET /api/security/keys/{key_id}/validation`):** Run Alice/Bob key match checks and randomness p-value tests (`monobit_p_value`, `runs_p_value`).
- **HKDF-SHA256 + AES-256-GCM Encrypt & Decrypt (`POST /api/encryption/encrypt`, `POST /api/encryption/decrypt`):**
  - Choose `key_id`, `party` (`alice` or `bob`), HKDF `context`, optional `associated_data` (AAD), and `plaintext`.
  - Auto-populates the Decrypt form with the generated `salt` and `message` (`nonce`, `ciphertext`, `associated_data`).
  - Includes a **Simulate Tamper** button to test AEAD tag rejection (`400 decryption_failed`).

### 6. API Explorer (`#/api`)

- Interactive directory of every REST endpoint in the BB84 engine.
- Loads editable path parameters and sample JSON request bodies, generates copyable `curl` commands, displays HTTP status codes and JSON responses (including `{"error": {"code", "message"}}` error envelopes), and keeps a live request/latency log of all calls made across the UI.

---

## Preset Scenarios

| Preset | Qubits | Fiber | Noise | Attacks | Expected Outcome |
| --- | --- | --- | --- | --- | --- |
| **Honest 5 km (2% noise)** | `60,000` | `5 km` | `depolarizing` (`qber: 0.02`) | None | `secure`, ~2% QBER, key distilled |
| **Full Eve Attack (p = 1.0)** | `60,000` | `5 km` | `depolarizing` (`qber: 0.02`) | 1 Eve (`p = 1.0`) | `insecure`, ~25% QBER, aborted |
| **Partial Eve (p = 0.2)** | `100,000` | `0 km` | None | 1 Eve (`p = 0.2`) | Key distilled, `eavesdropping_suspected: true` |
| **Two Sequential Eves** | `60,000` | `2 km` | `depolarizing` (`qber: 0.01`) | 2 Eves (`p = 1.0` each) | `insecure`, ~37.5% QBER, aborted |
| **Tiny Sample (Inconclusive)** | `350` | `12 km` | `depolarizing` (`qber: 0.06`) | None | `inconclusive` (sample too small to bound below 11%) |

---

## API Endpoints Covered

| Method | Path | Used In |
| --- | --- | --- |
| `GET` | `/`, `/health` | Top bar connection status, API Explorer |
| `POST` | `/api/simulation/run` | Overview (`SimulationLab`) |
| `GET` | `/api/simulation` | Overview history list, Security & QBER |
| `GET` / `DELETE` | `/api/simulation/{id}` | Simulation Results page, Overview history |
| `GET` | `/api/attacks` | Security & QBER |
| `POST` | `/api/attacks/validate` | Overview (Advanced Options), API Explorer |
| `POST` | `/api/security/analyze` | Security & QBER |
| `POST` | `/api/security/qber` | Security & QBER |
| `GET` | `/api/security/thresholds` | Security & QBER |
| `GET` | `/api/security/keys/{key_id}/validation` | Key Vault & AES-GCM |
| `POST` | `/api/encryption/encrypt` | Key Vault & AES-GCM |
| `POST` | `/api/encryption/decrypt` | Key Vault & AES-GCM |
| `GET` | `/api/encryption/keys` | Key Vault & AES-GCM |
| `GET` / `DELETE` | `/api/encryption/keys/{id}` | Key Vault & AES-GCM, API Explorer |

---

## Project Structure

```text
bb84-frontend/
  index.html                           App HTML entry point
  package.json                         Dependencies (React 19, lucide-react) & scripts
  vite.config.js                       Vite server (host: true, port: 5173) & /remote-engine proxy
  src/
    main.jsx                           React root mount
    App.jsx                            Top bar, mode switcher, hash router, and page shell
    index.css                          Light-themed, solid-color stylesheet
    services/
      bb84ApiClient.js                 HTTP client for all 17 FastAPI endpoints + request logger
      bb84LocalEngine.js               Seeded browser BB84 physics + Web Crypto HKDF/AES-GCM mirror
    components/
      SimulationLab.jsx                Overview page (parameters, presets, topology preview, history)
      NetworkInfographic.jsx           Icon-based quantum network topology & summary metric cards
      SimulationResultPage.jsx         Dedicated results page keyed by simulation_id
      SimulationDetailsModal.jsx       Modal with technical KPIs, QBER gauge, Cascade, and qubit trace
      QberGaugeChart.jsx               SVG confidence interval gauge & bit-budget waterfall
      SecurityAnalyzerView.jsx         Thresholds, attack catalog, re-analyze, and raw-bit QBER tool
      KeyVaultCryptoView.jsx           Key vault, validation inspector, and AES-256-GCM workbench
      ApiExplorerView.jsx              Interactive REST console, curl builder, and live traffic log
```

---

## Available Scripts

Run inside `bb84-frontend/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server on port `5173` |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run `oxlint` across all source files |

---

## Troubleshooting

- **"Unable to reach ..." when using Live FastAPI:**
  - If you entered `http://<server-ip>:8000` directly, the backend is likely blocking cross-origin requests (`BB84_CORS_ORIGINS` is empty by default). Click **Proxy (`192.168.29.126`)** / `/remote-engine` instead, or start `uvicorn` with `BB84_CORS_ORIGINS=http://127.0.0.1:5173`.
  - If connecting across two laptops on Wi-Fi, ensure `uvicorn` was started with `--host 0.0.0.0 --port 8000` and that TCP port `8000` is allowed through the host firewall.
- **Changes not showing after editing files:**
  - Perform a hard refresh (`Ctrl + Shift + R` on Windows/Linux or `Cmd + Shift + R` on macOS).
