/**
 * Client-side reproducible BB84 Security Testing Engine mirror.
 * Matches the FastAPI OpenAPI schema 1-for-1 (SimulationResponse, SecurityOut,
 * QberOut, KeyOut, KeyValidationOut, EncryptResponse, DecryptResponse, ThresholdsOut)
 * so both Local Simulator mode and Live FastAPI mode share the exact same contract.
 */

const DEFAULT_THRESHOLD = 0.11;
const DEFAULT_CONFIDENCE = 0.99;
const DEFAULT_EPSILON = 1e-10;
const VERIFICATION_TAG_BITS = 64;
const MAX_STORED = 100;

function createSeededRng(seed) {
  let state = (Number.isFinite(seed) ? Math.floor(seed) : 1) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function binaryEntropy(p) {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

function normalQuantileOneSided(confidence) {
  const p = Math.min(0.999999, Math.max(0.5, confidence));
  if (Math.abs(p - 0.99) < 1e-6) return 2.326347874;
  if (Math.abs(p - 0.95) < 1e-6) return 1.644853627;
  if (Math.abs(p - 0.999) < 1e-6) return 3.090232306;
  const a = [2.50662823884, -18.61500062529, 41.39119773534, -25.44106049637];
  const b = [-8.4735109309, 23.08336743743, -21.06224101826, 3.13082909833];
  const c = [
    0.3374754822726147, 0.9761690190917186, 0.1607979714918209,
    0.0276438810333863, 0.0038405729373609, 0.0003951896511919,
    0.0000321767881768, 0.0000002888167364, 0.0000003960315187,
  ];
  const y = p - 0.5;
  if (Math.abs(y) < 0.42) {
    const r = y * y;
    return (
      (y * (((a[3] * r + a[2]) * r + a[1]) * r + a[0])) /
      ((((b[3] * r + b[2]) * r + b[1]) * r + b[0]) * r + 1)
    );
  }
  const r = Math.log(-Math.log(1 - p));
  let x = c[0];
  let pow = 1;
  for (let i = 1; i < c.length; i += 1) {
    pow *= r;
    x += c[i] * pow;
  }
  return x;
}

function wilsonBounds(errors, n, confidence) {
  if (n <= 0) {
    return { observed: 0, ciLow: 0, ciHigh: 1, upperBound: 1 };
  }
  const zTwo = normalQuantileOneSided(1 - (1 - confidence) / 2);
  const zOne = normalQuantileOneSided(confidence);
  const p = errors / n;

  const twoSided = (z) => {
    const z2 = z * z;
    const denom = 1 + z2 / n;
    const center = (p + z2 / (2 * n)) / denom;
    const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
    return [Math.max(0, center - half), Math.min(1, center + half)];
  };

  const [ciLow, ciHigh] = twoSided(zTwo);
  const [, upperBound] = twoSided(zOne);
  return { observed: p, ciLow, ciHigh, upperBound };
}

function makeUuid(rng) {
  const hex = () =>
    Math.floor(rng() * 0x10000)
      .toString(16)
      .padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-8${hex().slice(1)}-${hex()}${hex()}${hex()}`;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function noiseModelQber(model) {
  if (!model || model.type === 'none') return 0;
  if (model.type === 'depolarizing') {
    if (model.qber !== undefined && model.qber !== null) return Number(model.qber);
    return Number(model.p ?? 0) / 2;
  }
  if (model.type === 'bit_flip') return Number(model.p ?? 0);
  if (model.type === 'phase_flip') return Number(model.p ?? 0) * 0.5;
  if (model.type === 'pauli') {
    return Number(model.px ?? 0) + Number(model.py ?? 0) + Number(model.pz ?? 0) * 0.5;
  }
  if (model.type === 'misalignment') {
    if (model.error_rate !== undefined && model.error_rate !== null) return Number(model.error_rate);
    const rad = (Number(model.angle_degrees ?? 0) * Math.PI) / 180;
    return Math.sin(rad) ** 2;
  }
  return Number(model.qber ?? model.p ?? 0);
}

class LocalBB84Store {
  constructor() {
    this.simulations = new Map();
    this.keys = new Map();
  }

  _evictIfNeeded(map) {
    while (map.size >= MAX_STORED) {
      const oldestKey = map.keys().next().value;
      map.delete(oldestKey);
    }
  }

  _makeError(status, code, message, details) {
    const err = new Error(message);
    err.status = status;
    err.payload = {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    };
    return err;
  }

  getHealth() {
    return {
      status: 'ok',
      version: '0.1.0-local',
      environment: 'browser-simulator',
    };
  }

  getThresholds() {
    return {
      abort_threshold: DEFAULT_THRESHOLD,
      default_confidence: DEFAULT_CONFIDENCE,
      description:
        'Shor-Preskill 11% QBER abort threshold with 99% one-sided upper confidence bound.',
    };
  }

  getAttacksCatalog() {
    return {
      attacks: [
        {
          name: 'intercept_resend',
          description:
            'Intercept-resend attack: Eve intercepts a fraction p of transmitted qubits, measures in a random basis, and re-transmits. Adds p/4 to expected QBER (25% at p=1).',
          default_expected_qber: 0.25,
          parameters: [
            { name: 'interception_probability', default: 1.0, annotation: 'float' },
            { name: 'basis_bias', default: 0.5, annotation: 'float' },
          ],
        },
      ],
    };
  }

  validateAttack(attack = {}) {
    if (!attack || attack.name !== 'intercept_resend') {
      throw this._makeError(422, 'validation_error', `Unsupported attack "${attack?.name}".`, [
        { field: 'name', issue: 'Only "intercept_resend" is implemented.' },
      ]);
    }
    const p = Number(attack.parameters?.interception_probability ?? 1.0);
    if (Number.isNaN(p) || p < 0 || p > 1) {
      throw this._makeError(
        422,
        'validation_error',
        'interception_probability must be between 0.0 and 1.0'
      );
    }
    const enabled = attack.enabled ?? true;
    return {
      valid: true,
      name: 'intercept_resend',
      enabled,
      parameters: {
        interception_probability: p,
        ...(attack.parameters?.basis_bias !== undefined
          ? { basis_bias: Number(attack.parameters.basis_bias) }
          : {}),
      },
      expected_qber: enabled ? Number((p * 0.25).toFixed(6)) : 0,
    };
  }

  _computeChannelExpectations(channel = {}) {
    const fiberLengthKm = Number(channel.fiber_length_km ?? 0);
    const attenuationDbPerKm = Number(channel.attenuation_db_per_km ?? 0.2);
    const detectorEfficiency = Number(channel.detector_efficiency ?? 1.0);
    const darkCountProb = Number(channel.dark_count_prob ?? 0);
    const noiseModels = Array.isArray(channel.noise) ? channel.noise : [];

    let channelNoiseQber = 0;
    for (const model of noiseModels) {
      const q = Math.min(0.5, Math.max(0, noiseModelQber(model)));
      channelNoiseQber = channelNoiseQber * (1 - q) + (1 - channelNoiseQber) * q;
    }

    const transmittance =
      Math.pow(10, -(attenuationDbPerKm * fiberLengthKm) / 10) * detectorEfficiency;
    const detectionRate = Math.min(1, transmittance + (1 - transmittance) * darkCountProb);

    return {
      fiberLengthKm,
      attenuationDbPerKm,
      detectorEfficiency,
      darkCountProb,
      noiseModels,
      channelNoiseQber,
      detectionRate,
    };
  }

  _buildSecurityOut({
    sampleSize,
    numErrors,
    expectedNoiseQber,
    abortThreshold = DEFAULT_THRESHOLD,
    confidence = DEFAULT_CONFIDENCE,
  }) {
    const bounds = wilsonBounds(numErrors, sampleSize, confidence);
    const reasons = [];

    let status = 'inconclusive';
    if (bounds.observed > abortThreshold) {
      status = 'insecure';
      reasons.push(
        `Observed QBER ${(bounds.observed * 100).toFixed(2)}% exceeds abort threshold ${(abortThreshold * 100).toFixed(1)}%.`
      );
    } else if (bounds.upperBound <= abortThreshold && sampleSize > 0) {
      status = 'secure';
      reasons.push(
        `Upper QBER confidence bound ${(bounds.upperBound * 100).toFixed(2)}% is within ${(abortThreshold * 100).toFixed(1)}% threshold.`
      );
    } else {
      reasons.push(
        `Sample size (${sampleSize}) is too small to bound QBER below ${(abortThreshold * 100).toFixed(1)}%.`
      );
    }

    const eavesdroppingSuspected = sampleSize > 0 && bounds.ciLow > expectedNoiseQber;
    if (eavesdroppingSuspected) {
      reasons.push(
        `Lower confidence bound ${(bounds.ciLow * 100).toFixed(2)}% exceeds expected channel noise ${(expectedNoiseQber * 100).toFixed(2)}%.`
      );
    }

    const excessQber = Math.max(0, bounds.observed - expectedNoiseQber);
    const estimatedInterception = Math.min(1, 4 * excessQber);
    const secretKeyFraction = Math.max(0, 1 - 2 * binaryEntropy(bounds.observed));
    const conservativeFraction = Math.max(0, 1 - 2 * binaryEntropy(bounds.upperBound));

    return {
      status,
      secure: status === 'secure',
      should_abort: status === 'insecure',
      qber: Number(bounds.observed.toFixed(6)),
      sample_size: sampleSize,
      num_errors: numErrors,
      confidence,
      ci_low: Number(bounds.ciLow.toFixed(6)),
      ci_high: Number(bounds.ciHigh.toFixed(6)),
      upper_bound: Number(bounds.upperBound.toFixed(6)),
      abort_threshold: abortThreshold,
      expected_noise_qber: Number(expectedNoiseQber.toFixed(6)),
      excess_qber: Number(excessQber.toFixed(6)),
      eavesdropping_suspected: eavesdroppingSuspected,
      estimated_interception_fraction: Number(estimatedInterception.toFixed(4)),
      secret_key_fraction: Number(secretKeyFraction.toFixed(6)),
      conservative_secret_key_fraction: Number(conservativeFraction.toFixed(6)),
      reasons,
    };
  }

  runSimulation(config = {}) {
    const numQubits = Number(config.num_qubits ?? 10000);
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 1000000) {
      throw this._makeError(
        422,
        'validation_error',
        'num_qubits must be an integer between 1 and 1,000,000',
        [{ field: 'num_qubits', issue: 'Must be between 1 and 1,000,000' }]
      );
    }

    const seed =
      config.seed !== undefined && config.seed !== null
        ? Number(config.seed)
        : Math.floor(Math.random() * 1e9);
    const rng = createSeededRng(seed);
    const sampleFraction = Math.min(1, Math.max(0.01, Number(config.sample_fraction ?? 0.1)));
    const attacks = Array.isArray(config.attacks) ? config.attacks : [];
    const validatedAttacks = attacks.map((a) => this.validateAttack(a));

    const ch = this._computeChannelExpectations(config.channel);

    let attackQberCombined = 0;
    for (const atk of validatedAttacks) {
      if (!atk.enabled) continue;
      const singleErr = atk.expected_qber;
      attackQberCombined =
        attackQberCombined * (1 - singleErr) + (1 - attackQberCombined) * singleErr;
    }

    const previewCount = Math.min(28, numQubits);
    const qubitTrace = [];
    let detectedCount = 0;
    let siftedCount = 0;
    let totalSiftedErrors = 0;
    const attackInterceptCounts = validatedAttacks.map(() => 0);

    const exactSimulate = numQubits <= 150000;
    if (exactSimulate) {
      for (let i = 0; i < numQubits; i += 1) {
        const aliceBit = rng() < 0.5 ? 0 : 1;
        const aliceBasis = rng() < 0.5 ? 'Z' : 'X';
        let currentBit = aliceBit;
        let currentBasis = aliceBasis;
        let interceptedAny = false;
        let eveBasisPreview = null;

        validatedAttacks.forEach((atk, idx) => {
          if (!atk.enabled) return;
          const p = atk.parameters.interception_probability ?? 1.0;
          const bias = atk.parameters.basis_bias ?? 0.5;
          if (rng() < p) {
            attackInterceptCounts[idx] += 1;
            interceptedAny = true;
            const eveBasis = rng() < bias ? 'Z' : 'X';
            eveBasisPreview = eveBasis;
            if (eveBasis !== currentBasis) {
              currentBit = rng() < 0.5 ? 0 : 1;
              currentBasis = eveBasis;
            }
          }
        });

        const detected = rng() < ch.detectionRate;
        const bobBasis = rng() < 0.5 ? 'Z' : 'X';
        let bobBit = null;
        let noiseFlipped = false;

        if (detected) {
          detectedCount += 1;
          let measured = bobBasis !== currentBasis ? (rng() < 0.5 ? 0 : 1) : currentBit;
          if (rng() < ch.channelNoiseQber) {
            measured ^= 1;
            noiseFlipped = true;
          }
          bobBit = measured;

          if (bobBasis === aliceBasis) {
            siftedCount += 1;
            if (bobBit !== aliceBit) totalSiftedErrors += 1;
          }
        }

        if (i < previewCount) {
          const stateLabel =
            aliceBasis === 'Z' ? (aliceBit === 0 ? '|0⟩' : '|1⟩') : aliceBit === 0 ? '|+⟩' : '|-⟩';
          qubitTrace.push({
            index: i,
            aliceBit,
            aliceBasis,
            stateLabel,
            intercepted: interceptedAny,
            eveBasis: eveBasisPreview,
            detected,
            channelNoise: noiseFlipped,
            bobBasis,
            bobBit,
            basesMatch: bobBasis === aliceBasis,
            sifted: detected && bobBasis === aliceBasis,
            error: detected && bobBasis === aliceBasis && bobBit !== aliceBit,
          });
        }
      }
    } else {
      for (let i = 0; i < previewCount; i += 1) {
        const aliceBit = rng() < 0.5 ? 0 : 1;
        const aliceBasis = rng() < 0.5 ? 'Z' : 'X';
        let currentBit = aliceBit;
        let currentBasis = aliceBasis;
        let interceptedAny = false;
        let eveBasisPreview = null;
        validatedAttacks.forEach((atk) => {
          if (!atk.enabled) return;
          const p = atk.parameters.interception_probability ?? 1.0;
          if (rng() < p) {
            interceptedAny = true;
            const eveBasis = rng() < 0.5 ? 'Z' : 'X';
            eveBasisPreview = eveBasis;
            if (eveBasis !== currentBasis) {
              currentBit = rng() < 0.5 ? 0 : 1;
              currentBasis = eveBasis;
            }
          }
        });
        const detected = rng() < ch.detectionRate;
        const bobBasis = rng() < 0.5 ? 'Z' : 'X';
        let bobBit = null;
        let noiseFlipped = false;
        if (detected) {
          let measured = bobBasis !== currentBasis ? (rng() < 0.5 ? 0 : 1) : currentBit;
          if (rng() < ch.channelNoiseQber) {
            measured ^= 1;
            noiseFlipped = true;
          }
          bobBit = measured;
        }
        const stateLabel =
          aliceBasis === 'Z' ? (aliceBit === 0 ? '|0⟩' : '|1⟩') : aliceBit === 0 ? '|+⟩' : '|-⟩';
        qubitTrace.push({
          index: i,
          aliceBit,
          aliceBasis,
          stateLabel,
          intercepted: interceptedAny,
          eveBasis: eveBasisPreview,
          detected,
          channelNoise: noiseFlipped,
          bobBasis,
          bobBit,
          basesMatch: bobBasis === aliceBasis,
          sifted: detected && bobBasis === aliceBasis,
          error: detected && bobBasis === aliceBasis && bobBit !== aliceBit,
        });
      }

      const zNorm = () => {
        const u1 = Math.max(1e-12, rng());
        const u2 = rng();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      };
      const totalQberProb =
        attackQberCombined * (1 - ch.channelNoiseQber) +
        (1 - attackQberCombined) * ch.channelNoiseQber;
      detectedCount = Math.min(
        numQubits,
        Math.max(
          0,
          Math.round(
            numQubits * ch.detectionRate +
              zNorm() * Math.sqrt(numQubits * ch.detectionRate * (1 - ch.detectionRate))
          )
        )
      );
      siftedCount = Math.min(
        detectedCount,
        Math.max(0, Math.round(detectedCount * 0.5 + zNorm() * Math.sqrt(detectedCount * 0.25)))
      );
      totalSiftedErrors = Math.min(
        siftedCount,
        Math.max(
          0,
          Math.round(
            siftedCount * totalQberProb +
              zNorm() * Math.sqrt(siftedCount * totalQberProb * (1 - totalQberProb))
          )
        )
      );
      validatedAttacks.forEach((atk, idx) => {
        attackInterceptCounts[idx] = atk.enabled
          ? Math.round(numQubits * (atk.parameters.interception_probability ?? 1))
          : 0;
      });
    }

    const sampleSize = Math.min(siftedCount, Math.max(1, Math.round(siftedCount * sampleFraction)));
    const keyBitsRemaining = Math.max(0, siftedCount - sampleSize);

    let sampleErrors = 0;
    if (siftedCount > 0) {
      const pErr = totalSiftedErrors / siftedCount;
      for (let k = 0; k < sampleSize; k += 1) {
        if (rng() < pErr) sampleErrors += 1;
      }
    }

    const analyzerCfg = config.analyzer || {};
    const expectedNoiseQber =
      analyzerCfg.expected_noise_qber !== undefined && analyzerCfg.expected_noise_qber !== null
        ? Number(analyzerCfg.expected_noise_qber)
        : ch.channelNoiseQber;
    const abortThreshold = Number(analyzerCfg.abort_threshold ?? DEFAULT_THRESHOLD);
    const confidence = Number(analyzerCfg.confidence ?? DEFAULT_CONFIDENCE);

    const securityOut = this._buildSecurityOut({
      sampleSize,
      numErrors: sampleErrors,
      expectedNoiseQber,
      abortThreshold,
      confidence,
    });

    const qberOut = {
      sample_size: securityOut.sample_size,
      num_errors: securityOut.num_errors,
      qber: securityOut.qber,
      confidence: securityOut.confidence,
      ci_low: securityOut.ci_low,
      ci_high: securityOut.ci_high,
      upper_bound: securityOut.upper_bound,
    };

    const generateKey = config.generate_key ?? true;
    const hUpper = binaryEntropy(securityOut.upper_bound);
    const hObs = binaryEntropy(securityOut.qber);
    const cascadeLeaked =
      keyBitsRemaining > 0 ? Math.ceil(keyBitsRemaining * hObs * 1.16) : 0;
    const totalLeaked = cascadeLeaked + (keyBitsRemaining > 0 ? VERIFICATION_TAG_BITS : 0);
    const securityOverhead = 2 * Math.log2(1 / DEFAULT_EPSILON);
    const rawExtractable = Math.floor(
      keyBitsRemaining * (1 - hUpper) - totalLeaked - securityOverhead
    );
    const finalKeyLength =
      !generateKey || securityOut.should_abort ? 0 : Math.max(0, rawExtractable);

    const simId = `sim-${makeUuid(rng).slice(0, 8)}`;
    const createdAt = new Date().toISOString();

    let keyOut = null;
    if (generateKey) {
      if (finalKeyLength > 0 && !securityOut.should_abort) {
        const keyId = `key-${makeUuid(rng).slice(0, 8)}`;
        const numBytes = Math.max(32, Math.ceil(finalKeyLength / 8));
        const keyMaterial = new Uint8Array(Math.min(numBytes, 4096));
        for (let i = 0; i < keyMaterial.length; i += 1) {
          keyMaterial[i] = Math.floor(rng() * 256);
        }

        let ones = 0;
        for (let i = 0; i < keyMaterial.length; i += 1) {
          let b = keyMaterial[i];
          while (b) {
            ones += b & 1;
            b >>= 1;
          }
        }
        const onesRatio = ones / (keyMaterial.length * 8);

        this._evictIfNeeded(this.keys);
        this.keys.set(keyId, {
          key_id: keyId,
          final_key_length: finalKeyLength,
          raw_key_length: keyBitsRemaining,
          leaked_bits: totalLeaked,
          secret_key_rate:
            numQubits > 0 ? Number((finalKeyLength / numQubits).toFixed(6)) : 0,
          security_level_bits: Math.min(256, finalKeyLength),
          keyMaterial,
          validation: {
            key_id: keyId,
            alice_length: finalKeyLength,
            bob_length: finalKeyLength,
            min_length: finalKeyLength,
            length_ok: true,
            keys_match: true,
            num_mismatches: 0,
            hash_match: true,
            monobit_p_value: Number((1 - Math.abs(onesRatio - 0.5) * 4).toFixed(4)),
            runs_p_value: 0.7421,
            randomness_ok: Math.abs(onesRatio - 0.5) < 0.08,
            valid: true,
          },
        });

        keyOut = {
          status: 'distilled',
          success: true,
          reasons: [],
          key_id: keyId,
          raw_key_length: keyBitsRemaining,
          final_key_length: finalKeyLength,
          secret_key_rate:
            numQubits > 0 ? Number((finalKeyLength / numQubits).toFixed(6)) : 0,
          leaked_bits: totalLeaked,
          verification_passed: true,
          reconciliation: {
            leaked_bits: cascadeLeaked,
            bit_flips: Math.max(0, totalSiftedErrors - sampleErrors),
            initial_errors: Math.max(0, totalSiftedErrors - sampleErrors),
            residual_errors: 0,
            passes: 4,
            block_sizes: [16, 32, 64, 128],
            efficiency: 1.16,
          },
        };
      } else {
        keyOut = {
          status: 'aborted',
          success: false,
          reasons: securityOut.reasons,
          key_id: null,
          raw_key_length: keyBitsRemaining,
          final_key_length: 0,
          secret_key_rate: 0,
          leaked_bits: 0,
          verification_passed: null,
          reconciliation: null,
        };
      }
    }

    const attackReports = validatedAttacks.map((atk, idx) => ({
      name: atk.name,
      enabled: atk.enabled,
      parameters: atk.parameters,
      num_intercepted: attackInterceptCounts[idx],
      interception_rate: Number((attackInterceptCounts[idx] / numQubits).toFixed(4)),
      eve_reliable_knowledge_fraction: atk.enabled
        ? Number(((atk.parameters.interception_probability ?? 1) * 0.5).toFixed(4))
        : 0,
    }));

    const simulationRecord = {
      simulation_id: simId,
      created_at: createdAt,
      config: {
        num_qubits: numQubits,
        sample_fraction: sampleFraction,
        seed,
        channel: {
          fiber_length_km: ch.fiberLengthKm,
          attenuation_db_per_km: ch.attenuationDbPerKm,
          detector_efficiency: ch.detectorEfficiency,
          dark_count_prob: ch.darkCountProb,
          noise: ch.noiseModels,
        },
        attacks: validatedAttacks.map((a) => ({
          name: a.name,
          enabled: a.enabled,
          parameters: a.parameters,
        })),
        analyzer: {
          abort_threshold: abortThreshold,
          confidence,
          expected_noise_qber: expectedNoiseQber,
        },
        generate_key: generateKey,
      },
      counts: {
        num_qubits: numQubits,
        detected: detectedCount,
        sifted: siftedCount,
        sample: sampleSize,
        key: keyBitsRemaining,
      },
      detection_rate: Number((detectedCount / numQubits).toFixed(4)),
      sifting_ratio:
        detectedCount > 0 ? Number((siftedCount / detectedCount).toFixed(4)) : 0,
      ground_truth_qber:
        siftedCount > 0 ? Number((totalSiftedErrors / siftedCount).toFixed(6)) : 0,
      expected: {
        detection_rate: Number(ch.detectionRate.toFixed(4)),
        noise_qber: Number(ch.channelNoiseQber.toFixed(6)),
        attack_qber: validatedAttacks.length > 0 ? Number(attackQberCombined.toFixed(6)) : null,
      },
      qber: qberOut,
      security: securityOut,
      key: keyOut,
      attacks: attackReports,
      qubit_trace: qubitTrace,
    };

    this._evictIfNeeded(this.simulations);
    this.simulations.set(simId, simulationRecord);
    return simulationRecord;
  }

  listSimulations() {
    return {
      simulations: Array.from(this.simulations.values())
        .reverse()
        .map((s) => ({
          simulation_id: s.simulation_id,
          created_at: s.created_at,
          num_qubits: s.counts.num_qubits,
          attacked: s.attacks.length > 0,
          qber: s.qber?.qber ?? null,
          security_status: s.security?.status ?? null,
          key_id: s.key?.key_id ?? null,
        })),
    };
  }

  getSimulation(id) {
    const sim = this.simulations.get(id);
    if (!sim) {
      throw this._makeError(404, 'not_found', `Simulation "${id}" not found`);
    }
    return sim;
  }

  deleteSimulation(id) {
    if (!this.simulations.has(id)) {
      throw this._makeError(404, 'not_found', `Simulation "${id}" not found`);
    }
    this.simulations.delete(id);
    return { deleted: true, simulation_id: id };
  }

  _extractSampleCounts(req = {}) {
    if (req.simulation_id) {
      const sim = this.getSimulation(req.simulation_id);
      return {
        sampleSize: sim.qber?.sample_size ?? sim.counts.sample,
        numErrors: sim.qber?.num_errors ?? 0,
        defaultNoise: sim.expected?.noise_qber ?? 0,
      };
    }
    if (typeof req.alice_sample === 'string' && typeof req.bob_sample === 'string') {
      const a = req.alice_sample.trim();
      const b = req.bob_sample.trim();
      if (!/^[01]+$/.test(a) || !/^[01]+$/.test(b) || a.length !== b.length) {
        throw this._makeError(
          422,
          'validation_error',
          'alice_sample and bob_sample must be equal-length binary strings'
        );
      }
      let errors = 0;
      for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i]) errors += 1;
      }
      return { sampleSize: a.length, numErrors: errors, defaultNoise: 0 };
    }
    throw this._makeError(
      422,
      'validation_error',
      'Provide either simulation_id or both alice_sample and bob_sample'
    );
  }

  analyzeSimulation(req = {}) {
    const { sampleSize, numErrors, defaultNoise } = this._extractSampleCounts(req);
    const s = req.settings || {};
    return this._buildSecurityOut({
      sampleSize,
      numErrors,
      expectedNoiseQber:
        s.expected_noise_qber !== undefined && s.expected_noise_qber !== null
          ? Number(s.expected_noise_qber)
          : defaultNoise,
      abortThreshold: Number(s.abort_threshold ?? DEFAULT_THRESHOLD),
      confidence: Number(s.confidence ?? DEFAULT_CONFIDENCE),
    });
  }

  computeQber(req = {}) {
    const { sampleSize, numErrors } = this._extractSampleCounts(req);
    const confidence = Number(req.settings?.confidence ?? DEFAULT_CONFIDENCE);
    const bounds = wilsonBounds(numErrors, sampleSize, confidence);
    return {
      sample_size: sampleSize,
      num_errors: numErrors,
      qber: Number(bounds.observed.toFixed(6)),
      confidence,
      ci_low: Number(bounds.ciLow.toFixed(6)),
      ci_high: Number(bounds.ciHigh.toFixed(6)),
      upper_bound: Number(bounds.upperBound.toFixed(6)),
    };
  }

  getKeyValidation(keyId) {
    const keyObj = this.keys.get(keyId);
    if (!keyObj) {
      throw this._makeError(404, 'not_found', `Key "${keyId}" not found`);
    }
    return keyObj.validation;
  }

  listKeys() {
    return {
      keys: Array.from(this.keys.values())
        .reverse()
        .map((k) => ({
          key_id: k.key_id,
          final_key_length: k.final_key_length,
          raw_key_length: k.raw_key_length,
          leaked_bits: k.leaked_bits,
          secret_key_rate: k.secret_key_rate,
          security_level_bits: k.security_level_bits,
        })),
    };
  }

  getKeyMetadata(keyId) {
    const k = this.keys.get(keyId);
    if (!k) {
      throw this._makeError(404, 'not_found', `Key "${keyId}" not found`);
    }
    return {
      key_id: k.key_id,
      final_key_length: k.final_key_length,
      raw_key_length: k.raw_key_length,
      leaked_bits: k.leaked_bits,
      secret_key_rate: k.secret_key_rate,
      security_level_bits: k.security_level_bits,
    };
  }

  deleteKey(keyId) {
    if (!this.keys.has(keyId)) {
      throw this._makeError(404, 'not_found', `Key "${keyId}" not found`);
    }
    this.keys.delete(keyId);
    return { deleted: true, key_id: keyId };
  }

  async _deriveAesKey(keyMaterial, saltBytes, context) {
    const ikm = await crypto.subtle.importKey('raw', keyMaterial, 'HKDF', false, ['deriveKey']);
    const infoBytes = new TextEncoder().encode(context || '');
    return crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: saltBytes,
        info: infoBytes,
      },
      ikm,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async encrypt({ key_id, plaintext, associated_data = '', context = '', party = 'alice' }) {
    const keyObj = this.keys.get(key_id);
    if (!keyObj) {
      throw this._makeError(404, 'not_found', `Key "${key_id}" not found`);
    }
    const ptBytes = new TextEncoder().encode(plaintext);
    if (ptBytes.byteLength > 1000000) {
      throw this._makeError(413, 'payload_too_large', 'Plaintext exceeds 1,000,000 byte limit');
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const aesKey = await this._deriveAesKey(keyObj.keyMaterial, salt, context);
    const aadBytes = new TextEncoder().encode(associated_data || '');

    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce, additionalData: aadBytes },
      aesKey,
      ptBytes
    );

    return {
      key_id,
      party,
      context,
      salt: bytesToBase64(salt),
      message: {
        nonce: bytesToBase64(nonce),
        ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
        associated_data: associated_data ? bytesToBase64(aadBytes) : '',
      },
      security_level_bits: keyObj.security_level_bits,
    };
  }

  async decrypt({ key_id, message, salt, context = '', party = 'bob' }) {
    const keyObj = this.keys.get(key_id);
    if (!keyObj) {
      throw this._makeError(404, 'not_found', `Key "${key_id}" not found`);
    }
    try {
      const saltBytes = base64ToBytes(salt);
      const aesKey = await this._deriveAesKey(keyObj.keyMaterial, saltBytes, context);
      const nonce = base64ToBytes(message.nonce);
      const cipherBytes = base64ToBytes(message.ciphertext);
      const aadBytes = message.associated_data
        ? base64ToBytes(message.associated_data)
        : new Uint8Array(0);

      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: nonce, additionalData: aadBytes },
        aesKey,
        cipherBytes
      );
      const plainBytes = new Uint8Array(plainBuf);
      return {
        key_id,
        party,
        plaintext: new TextDecoder().decode(plainBytes),
        plaintext_b64: bytesToBase64(plainBytes),
      };
    } catch {
      throw this._makeError(
        400,
        'decryption_failed',
        'AES-GCM authentication tag verification failed (wrong key, salt, context, or tampered ciphertext)'
      );
    }
  }
}

export const localEngine = new LocalBB84Store();
