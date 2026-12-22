/**
 * Multi-sample GPS acquisition, permission bootstrap, & persistent watcher controller
 * for WayneMart Delivery Partner.
 *
 * Rules:
 * - Strictly uses native navigator.geolocation (getCurrentPosition + watchPosition).
 * - Never fakes permissions, coordinates, or GPS accuracy.
 * - Uses enableHighAccuracy: true, maximumAge: 0, timeout: 20000.
 * - Maintains a single continuous watcher across multi-sample refinement (up to 30s configurable)
 *   to avoid restarting GNSS / Wi-Fi fusion unnecessarily.
 */

export const MAX_GPS_ACCURACY_METERS = 120;
export const DEFAULT_ACQUISITION_WINDOW_MS = 30000;
export const MAX_ACQUISITION_WINDOW_MS = 30000;
export const GEOLOCATION_REQUEST_TIMEOUT_MS = 20000;

export function detectDeviceLocationProfile(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const ua = String(nav?.userAgent || '');
  const isAndroid = /Android/i.test(ua);
  const isMobileOs = isAndroid || /iPhone|iPad|iPod|Mobile/i.test(ua) || Boolean(nav?.userAgentData?.mobile);

  if (isAndroid || isMobileOs) {
    return {
      type: isAndroid ? 'ANDROID_MOBILE' : 'MOBILE_GPS',
      label: isAndroid ? 'Android Mobile GPS (GNSS)' : 'Mobile Device GPS',
      hasDedicatedGpsHardware: true,
      acquisitionWindowMs: DEFAULT_ACQUISITION_WINDOW_MS,
      goodFixSettleMs: 1800,
      minVerifiedSamplesForEarlyFinish: 2,
      preferredStopAccuracy: 50,
      maxSamples: 10,
      geolocationOptions: {
        enableHighAccuracy: true,
        timeout: GEOLOCATION_REQUEST_TIMEOUT_MS,
        maximumAge: 0,
      },
      retryDelayMs: 6000,
      maxAutoRetries: 3,
      guidance:
        `Android GPS (GNSS) active: move to an open area away from thick concrete roofs so GPS locks at <= ${MAX_GPS_ACCURACY_METERS} m (<= 50 m preferred).`,
    };
  }

  return {
    type: 'LAPTOP_WIFI',
    label: 'Laptop Browser (Wi-Fi / OS Location)',
    hasDedicatedGpsHardware: false,
    acquisitionWindowMs: DEFAULT_ACQUISITION_WINDOW_MS,
    goodFixSettleMs: 1200,
    minVerifiedSamplesForEarlyFinish: 2,
    preferredStopAccuracy: 50,
    maxSamples: 10,
    geolocationOptions: {
      enableHighAccuracy: true,
      timeout: GEOLOCATION_REQUEST_TIMEOUT_MS,
      maximumAge: 0,
    },
    retryDelayMs: 7000,
    maxAutoRetries: 3,
    guidance:
      `Desktop/Laptop browsers estimate location via Wi-Fi / OS Location Services (no dedicated GPS hardware). Keep Wi-Fi & OS Location ON, or open WayneMart Rider on Android Chrome if production Wi-Fi exceeds ${MAX_GPS_ACCURACY_METERS} m.`,
  };
}

export function isValidBrowserReading(reading) {
  if (!reading || typeof reading !== 'object') return false;
  const lat = Number(reading.lat);
  const lng = Number(reading.lng);
  const acc = Number(reading.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(acc)) return false;
  if (lat === 0 && lng === 0) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (acc <= 0 || acc > 100000) return false;
  return true;
}

export function posToGpsReading(pos, source = 'BROWSER_WATCH') {
  const capturedAt = Number(pos?.timestamp) || Date.now();
  return {
    lat: Number(pos?.coords?.latitude),
    lng: Number(pos?.coords?.longitude),
    accuracy: Number(pos?.coords?.accuracy),
    heading:
      pos?.coords?.heading !== null && pos?.coords?.heading !== undefined && Number.isFinite(Number(pos.coords.heading))
        ? Number(pos.coords.heading)
        : undefined,
    speedKmh:
      pos?.coords?.speed !== null && pos?.coords?.speed !== undefined && Number.isFinite(Number(pos.coords.speed))
        ? Math.round(Number(pos.coords.speed) * 3.6)
        : undefined,
    source,
    capturedAt,
    timestamp: capturedAt,
  };
}

export function selectBestGpsSample(samples = []) {
  const valid = samples.filter(isValidBrowserReading);
  if (!valid.length) return null;
  let best = valid[0];
  for (let i = 1; i < valid.length; i += 1) {
    const candidate = valid[i];
    if (candidate.accuracy < best.accuracy) {
      best = candidate;
    } else if (candidate.accuracy === best.accuracy && candidate.capturedAt > best.capturedAt) {
      best = candidate;
    }
  }
  return best;
}

export function formatGeolocationError(err, profile) {
  const code = Number(err?.code);
  const isLaptop = profile && !profile.hasDedicatedGpsHardware;
  if (code === 1) {
    return {
      state: 'DENIED',
      code: 'PERMISSION_DENIED',
      title: 'GPS Permission Denied',
      message:
        'Location access is blocked in Chrome. Enable Location permission in Chrome site settings for WayneMart, then tap Enable Location.',
    };
  }
  if (code === 3) {
    return {
      state: 'TIMEOUT',
      code: 'TIMEOUT',
      title: 'GPS Acquisition Timeout',
      message: isLaptop
        ? 'Laptop OS/Wi-Fi location lookup timed out after 20s. Ensure Wi-Fi and System Location Services are ON; retrying automatically.'
        : 'High-accuracy GPS lock timed out. Move to an open area away from thick roofs; searching for a better GPS signal...',
    };
  }
  return {
    state: 'UNAVAILABLE',
    code: 'POSITION_UNAVAILABLE',
    title: 'GPS Unavailable',
    message: isLaptop
      ? 'Desktop Wi-Fi / OS location signal is unavailable. Enable System Location Services + Wi-Fi or save Manual Fallback while offline.'
      : 'Device GPS signal is unavailable. Turn ON Device Location / High Accuracy mode.',
  };
}

export async function queryGeolocationPermissionState(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav?.permissions || typeof nav.permissions.query !== 'function') {
    return { state: 'unsupported', statusObj: null };
  }
  try {
    const statusObj = await nav.permissions.query({ name: 'geolocation' });
    return { state: statusObj?.state || 'prompt', statusObj };
  } catch {
    return { state: 'unsupported', statusObj: null };
  }
}

/**
 * Triggers native browser getCurrentPosition() cleanly (triggers Chrome's
 * "Allow WayneMart to know your location?" dialog when permission state is 'prompt').
 */
export function requestInitialPositionPermission({
  geolocationApi = typeof navigator !== 'undefined' ? navigator.geolocation : null,
  profile = detectDeviceLocationProfile(),
  timeout = GEOLOCATION_REQUEST_TIMEOUT_MS,
} = {}) {
  return new Promise((resolve) => {
    if (!geolocationApi || typeof geolocationApi.getCurrentPosition !== 'function') {
      resolve({
        ok: false,
        error: {
          state: 'UNAVAILABLE',
          code: 'UNAVAILABLE',
          title: 'GPS Unavailable',
          message: 'Browser geolocation API is not supported on this device.',
        },
      });
      return;
    }

    geolocationApi.getCurrentPosition(
      (pos) => {
        const reading = posToGpsReading(pos, 'BROWSER_SYNC');
        if (!isValidBrowserReading(reading)) {
          resolve({ ok: false, error: formatGeolocationError({ code: 2 }, profile) });
          return;
        }
        resolve({ ok: true, reading });
      },
      (err) => {
        const mapped = formatGeolocationError(err, profile);
        resolve({
          ok: false,
          permissionDenied: mapped.code === 'PERMISSION_DENIED',
          error: mapped,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: Number(timeout) || GEOLOCATION_REQUEST_TIMEOUT_MS,
        maximumAge: 0,
      }
    );
  });
}

export function clampAcquisitionWindowMs(value, fallback = DEFAULT_ACQUISITION_WINDOW_MS) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(MAX_ACQUISITION_WINDOW_MS, Math.max(2000, Math.round(num)));
}

/**
 * Single persistent watcher + up-to-30s multi-sample acquisition session controller.
 * - Never opens duplicate watchPosition watchers.
 * - Avoids restarting watchPosition when transitioning from weak readings -> good readings -> online live stream.
 * - Stops watchPosition cleanly via clearWatch on go-offline, permission denial, logout, or destroy().
 */
export function createGpsSessionController({
  geolocationApi = typeof navigator !== 'undefined' ? navigator.geolocation : null,
  profile = detectDeviceLocationProfile(),
  getAcceptedLimitMeters = () => MAX_GPS_ACCURACY_METERS,
  getAcquisitionWindowMs = () => profile.acquisitionWindowMs || DEFAULT_ACQUISITION_WINDOW_MS,
  onSampleUpdate,
  onVerifiedReading,
  onWindowWeak,
  onContinuousReading,
  onPermissionDenied,
  onTransientError,
} = {}) {
  let watchId = null;
  let acquisition = null;
  let continuousOnline = false;
  let destroyed = false;

  const clearWatcher = () => {
    if (watchId !== null && geolocationApi && typeof geolocationApi.clearWatch === 'function') {
      try {
        geolocationApi.clearWatch(watchId);
      } catch {}
    }
    watchId = null;
  };

  const clearAcquisitionTimers = () => {
    if (!acquisition) return;
    if (acquisition.windowTimerId !== null) {
      clearTimeout(acquisition.windowTimerId);
      acquisition.windowTimerId = null;
    }
    if (acquisition.settleTimerId !== null) {
      clearTimeout(acquisition.settleTimerId);
      acquisition.settleTimerId = null;
    }
  };

  const cancelAcquisition = () => {
    clearAcquisitionTimers();
    acquisition = null;
  };

  const stopIfIdle = () => {
    if (!continuousOnline && !acquisition) {
      clearWatcher();
    }
  };

  const handlePositionEvent = (reading) => {
    if (destroyed || !isValidBrowserReading(reading)) return;
    const limitMeters = Math.max(MAX_GPS_ACCURACY_METERS, Number(getAcceptedLimitMeters?.() || MAX_GPS_ACCURACY_METERS));

    if (acquisition && !acquisition.settled) {
      const acq = acquisition;
      acq.samples.push(reading);
      const roundedAcc = Math.round(reading.accuracy);
      if (acq.accuracyTrail[acq.accuracyTrail.length - 1] !== roundedAcc || acq.accuracyTrail.length === 0) {
        acq.accuracyTrail.push(roundedAcc);
        if (acq.accuracyTrail.length > 8) acq.accuracyTrail.shift();
      }
      const best = selectBestGpsSample(acq.samples);
      const remainingMs = Math.max(0, acq.startedAt + acq.windowMs - Date.now());

      if (typeof onSampleUpdate === 'function') {
        onSampleUpdate({
          best,
          latest: reading,
          samplesCount: acq.samples.length,
          accuracyTrail: [...acq.accuracyTrail],
          isWeak: best.accuracy > limitMeters,
          limitMeters,
          remainingMs,
          windowMs: acq.windowMs,
        });
      }

      if (best.accuracy <= limitMeters) {
        const earlyPreferredDone =
          best.accuracy <= profile.preferredStopAccuracy &&
          acq.samples.length >= profile.minVerifiedSamplesForEarlyFinish;

        if (earlyPreferredDone || acq.samples.length >= profile.maxSamples) {
          completeAcquisitionVerified(best);
          return;
        }

        if (acq.settleTimerId === null) {
          const settleDelay = Math.max(100, Math.min(profile.goodFixSettleMs || 1500, Math.max(100, remainingMs)));
          acq.settleTimerId = setTimeout(() => {
            if (!acquisition || acquisition !== acq || acq.settled || destroyed) return;
            const finalBest = selectBestGpsSample(acq.samples);
            if (finalBest && finalBest.accuracy <= Math.max(MAX_GPS_ACCURACY_METERS, Number(getAcceptedLimitMeters?.() || MAX_GPS_ACCURACY_METERS))) {
              completeAcquisitionVerified(finalBest);
            }
          }, settleDelay);
        }
      }
    }

    if (continuousOnline && typeof onContinuousReading === 'function') {
      onContinuousReading(reading);
    }
  };

  const completeAcquisitionVerified = (bestReading) => {
    const acq = acquisition;
    if (!acq || acq.settled || destroyed) return;
    acq.settled = true;
    clearAcquisitionTimers();
    const snapshot = {
      reading: bestReading,
      samplesCount: acq.samples.length,
      accuracyTrail: [...acq.accuracyTrail],
      elapsedMs: Date.now() - acq.startedAt,
      wantOnline: acq.wantOnline,
      source: acq.source,
    };
    acquisition = null;
    if (!acq.wantOnline) {
      stopIfIdle();
    }
    if (typeof onVerifiedReading === 'function') {
      onVerifiedReading(snapshot);
    }
  };

  const completeAcquisitionWeak = () => {
    const acq = acquisition;
    if (!acq || acq.settled || destroyed) return;
    acq.settled = true;
    clearAcquisitionTimers();
    const best = selectBestGpsSample(acq.samples);
    const snapshot = {
      best,
      samplesCount: acq.samples.length,
      accuracyTrail: [...acq.accuracyTrail],
      elapsedMs: Date.now() - acq.startedAt,
      windowMs: acq.windowMs,
      limitMeters: Math.max(MAX_GPS_ACCURACY_METERS, Number(getAcceptedLimitMeters?.() || MAX_GPS_ACCURACY_METERS)),
      wantOnline: acq.wantOnline,
      source: acq.source,
    };
    acquisition = null;
    stopIfIdle();
    if (typeof onWindowWeak === 'function') {
      onWindowWeak(snapshot);
    }
  };

  const ensureWatcherRunning = (sourceHint = 'BROWSER_WATCH') => {
    if (destroyed) return false;
    if (!geolocationApi || typeof geolocationApi.watchPosition !== 'function') {
      if (typeof onTransientError === 'function') {
        onTransientError({
          state: 'UNAVAILABLE',
          code: 'UNAVAILABLE',
          title: 'GPS Unavailable',
          message: 'Browser geolocation API is not supported on this device.',
        });
      }
      return false;
    }
    if (watchId !== null) return true;

    const { enableHighAccuracy, timeout, maximumAge } = profile.geolocationOptions;
    watchId = geolocationApi.watchPosition(
      (pos) => {
        const reading = posToGpsReading(pos, acquisition?.source || sourceHint || 'BROWSER_WATCH');
        handlePositionEvent(reading);
      },
      (geoErr) => {
        if (destroyed) return;
        const mapped = formatGeolocationError(geoErr, profile);
        if (mapped.code === 'PERMISSION_DENIED') {
          continuousOnline = false;
          cancelAcquisition();
          clearWatcher();
          if (typeof onPermissionDenied === 'function') {
            onPermissionDenied(mapped);
          }
          return;
        }
        // Only abort current acquisition on timeout/unavailable if window already has no remaining time;
        // otherwise notify UI and keep listening up to the 30s acquisition window.
        if (typeof onTransientError === 'function') {
          onTransientError(mapped);
        }
      },
      {
        enableHighAccuracy: Boolean(enableHighAccuracy),
        timeout: Number(timeout) || GEOLOCATION_REQUEST_TIMEOUT_MS,
        maximumAge: Number.isFinite(Number(maximumAge)) ? Number(maximumAge) : 0,
      }
    );
    return watchId !== null;
  };

  const startAcquisition = ({
    wantOnline = false,
    source = 'BROWSER_SYNC',
    initialReading = null,
    windowMsOverride = null,
  } = {}) => {
    if (destroyed) return false;

    // If an acquisition session is already running, promote wantOnline without resetting samples or restarting watcher!
    if (acquisition && !acquisition.settled) {
      if (wantOnline) acquisition.wantOnline = true;
      if (source) acquisition.source = source;
      if (initialReading && isValidBrowserReading(initialReading)) {
        handlePositionEvent(initialReading);
      }
      return ensureWatcherRunning(source);
    }

    const windowMs = clampAcquisitionWindowMs(
      windowMsOverride ?? getAcquisitionWindowMs?.() ?? profile.acquisitionWindowMs,
      DEFAULT_ACQUISITION_WINDOW_MS
    );

    const acq = {
      id: `${Date.now()}-${Math.random()}`,
      startedAt: Date.now(),
      windowMs,
      wantOnline: Boolean(wantOnline),
      source,
      samples: [],
      accuracyTrail: [],
      windowTimerId: null,
      settleTimerId: null,
      settled: false,
    };
    acquisition = acq;

    acq.windowTimerId = setTimeout(() => {
      if (acquisition === acq && !acq.settled && !destroyed) {
        completeAcquisitionWeak();
      }
    }, windowMs);

    const watcherStarted = ensureWatcherRunning(source);
    if (!watcherStarted) {
      cancelAcquisition();
      return false;
    }

    if (initialReading && isValidBrowserReading(initialReading)) {
      handlePositionEvent(initialReading);
    }
    return true;
  };

  const setOnlineTracking = (online) => {
    if (destroyed) return;
    continuousOnline = Boolean(online);
    if (continuousOnline) {
      ensureWatcherRunning('BROWSER_WATCH');
    } else {
      stopIfIdle();
    }
  };

  const stopAll = () => {
    continuousOnline = false;
    cancelAcquisition();
    clearWatcher();
  };

  const destroy = () => {
    destroyed = true;
    stopAll();
  };

  return {
    startAcquisition,
    setOnlineTracking,
    cancelAcquisition,
    stopAll,
    destroy,
    getState: () => ({
      hasActiveWatcher: watchId !== null,
      isAcquiring: Boolean(acquisition && !acquisition.settled),
      continuousOnline,
      watchId,
      samplesCount: acquisition?.samples?.length || 0,
      accuracyTrail: acquisition ? [...acquisition.accuracyTrail] : [],
    }),
  };
}

/**
 * Legacy promise wrapper built on createGpsSessionController for single-call usage / unit tests.
 */
export function acquireBestGpsReading({
  profile = detectDeviceLocationProfile(),
  geolocationApi = typeof navigator !== 'undefined' ? navigator.geolocation : null,
  acceptedLimitMeters = MAX_GPS_ACCURACY_METERS,
  acquisitionWindowMs = profile.acquisitionWindowMs || DEFAULT_ACQUISITION_WINDOW_MS,
  initialReading = null,
  onSample,
  signal,
  source = 'BROWSER_WATCH',
} = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocationApi || typeof geolocationApi.watchPosition !== 'function') {
      reject({
        state: 'UNAVAILABLE',
        code: 'UNAVAILABLE',
        title: 'GPS Unavailable',
        message: 'Browser geolocation API is not supported on this device.',
      });
      return;
    }
    if (signal?.aborted) {
      reject({ state: 'ABORTED', code: 'ABORTED', message: 'GPS acquisition cancelled.' });
      return;
    }

    let settled = false;
    const controller = createGpsSessionController({
      geolocationApi,
      profile,
      getAcceptedLimitMeters: () => acceptedLimitMeters,
      getAcquisitionWindowMs: () => acquisitionWindowMs,
      onSampleUpdate: (payload) => {
        if (typeof onSample === 'function') onSample(payload);
      },
      onVerifiedReading: (snapshot) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve({
          reading: snapshot.reading,
          samplesCount: snapshot.samplesCount,
          accuracyTrail: snapshot.accuracyTrail,
          stopReason: 'verified',
        });
      },
      onWindowWeak: (snapshot) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!snapshot.best) {
          reject({
            state: 'UNAVAILABLE',
            code: 'NO_VALID_SAMPLES',
            title: 'GPS Unavailable',
            message: 'No valid GPS coordinates were received.',
          });
          return;
        }
        resolve({
          reading: snapshot.best,
          samplesCount: snapshot.samplesCount,
          accuracyTrail: snapshot.accuracyTrail,
          stopReason: 'acquisition_window_elapsed',
        });
      },
      onPermissionDenied: (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      },
    });

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject({ state: 'ABORTED', code: 'ABORTED', message: 'GPS acquisition stopped.' });
    };

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      controller.destroy();
    };

    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    controller.startAcquisition({
      source,
      initialReading,
      windowMsOverride: acquisitionWindowMs,
    });
  });
}
