/**
 * Multi-sample GPS acquisition & device-profile helper for WayneMart Delivery Partner.
 * - Strictly uses navigator.geolocation.watchPosition with enableHighAccuracy: true.
 * - Never modifies, fakes, or lowers reported GPS accuracy.
 */

export function detectDeviceLocationProfile(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const ua = String(nav?.userAgent || '');
  const isAndroid = /Android/i.test(ua);
  const isMobileOs = isAndroid || /iPhone|iPad|iPod|Mobile/i.test(ua) || Boolean(nav?.userAgentData?.mobile);

  if (isAndroid || isMobileOs) {
    return {
      type: isAndroid ? 'ANDROID_MOBILE' : 'MOBILE_GPS',
      label: isAndroid ? 'Android Mobile GPS (GNSS)' : 'Mobile Device GPS',
      hasDedicatedGpsHardware: true,
      sampleWindowMs: 5000,
      preferredStopAccuracy: 50,
      maxSamples: 4,
      geolocationOptions: {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
      retryDelayMs: 7000,
      maxAutoRetries: 4,
      guidance: 'Keep device GPS enabled near open sky / window so GNSS locks at <= 100 m (<= 50 m preferred).',
    };
  }

  return {
    type: 'LAPTOP_WIFI',
    label: 'Laptop Browser (Wi-Fi / OS Location)',
    hasDedicatedGpsHardware: false,
    sampleWindowMs: 8500,
    preferredStopAccuracy: 50,
    maxSamples: 6,
    geolocationOptions: {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    },
    retryDelayMs: 9000,
    maxAutoRetries: 3,
    guidance:
      'Laptops do not have dedicated GPS hardware and estimate position via Wi-Fi / OS Location Services. Turn Wi-Fi & OS Location ON (or use Android mobile GPS when exceeding 100 m in production).',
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
        'Location permission was denied. Allow location access in your browser site settings and tap Sync GPS (or save Manual Fallback coordinates while offline).',
    };
  }
  if (code === 3) {
    return {
      state: 'TIMEOUT',
      code: 'TIMEOUT',
      title: 'GPS Acquisition Timeout',
      message: isLaptop
        ? 'Laptop OS/Wi-Fi location lookup timed out. Ensure Wi-Fi and System Location Services are enabled, then retrying automatically.'
        : 'High-accuracy GPS lock timed out. Move to an open area away from thick roofs; retrying automatically.',
    };
  }
  return {
    state: 'UNAVAILABLE',
    code: 'POSITION_UNAVAILABLE',
    title: 'GPS Unavailable',
    message: isLaptop
      ? 'Laptop location signal is unavailable. Enable OS Location Services + Wi-Fi or enter Manual Fallback while offline.'
      : 'Device GPS signal is currently unavailable. Check that GPS / Location mode is turned ON.',
  };
}

/**
 * Acquires multiple live readings from navigator.geolocation.watchPosition({ enableHighAccuracy: true, maximumAge: 0 })
 * and resolves with the reading reporting the lowest valid accuracy in meters.
 */
export function acquireBestGpsReading({
  profile = detectDeviceLocationProfile(),
  geolocationApi = typeof navigator !== 'undefined' ? navigator.geolocation : null,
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

    let watchId = null;
    let windowTimerId = null;
    let safetyTimerId = null;
    let settled = false;
    const validSamples = [];

    const cleanup = () => {
      if (watchId !== null) {
        try {
          geolocationApi.clearWatch(watchId);
        } catch {}
        watchId = null;
      }
      if (windowTimerId !== null) {
        clearTimeout(windowTimerId);
        windowTimerId = null;
      }
      if (safetyTimerId !== null) {
        clearTimeout(safetyTimerId);
        safetyTimerId = null;
      }
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const finishWithBest = (reason) => {
      if (settled) return;
      settled = true;
      cleanup();
      const best = selectBestGpsSample(validSamples);
      if (!best) {
        reject({
          state: 'UNAVAILABLE',
          code: 'NO_VALID_SAMPLES',
          title: 'GPS Unavailable',
          message: 'No valid GPS coordinates were received.',
        });
        return;
      }
      resolve({
        reading: best,
        samplesCount: validSamples.length,
        latestReading: validSamples[validSamples.length - 1],
        stopReason: reason,
      });
    };

    const fail = (mappedErr) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(mappedErr);
    };

    const onAbort = () => {
      fail({ state: 'ABORTED', code: 'ABORTED', message: 'GPS acquisition stopped.' });
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const { enableHighAccuracy, timeout, maximumAge } = profile.geolocationOptions;
    const totalBudgetMs = (Number(timeout) || 15000) + (Number(profile.sampleWindowMs) || 5000) + 1000;

    safetyTimerId = setTimeout(() => {
      if (validSamples.length > 0) {
        finishWithBest('window_complete');
      } else {
        fail(formatGeolocationError({ code: 3 }, profile));
      }
    }, totalBudgetMs);

    watchId = geolocationApi.watchPosition(
      (pos) => {
        if (settled) return;
        const candidate = {
          lat: Number(pos?.coords?.latitude),
          lng: Number(pos?.coords?.longitude),
          accuracy: Number(pos?.coords?.accuracy),
          heading: pos?.coords?.heading !== null && pos?.coords?.heading !== undefined ? Number(pos.coords.heading) : undefined,
          speedKmh:
            pos?.coords?.speed !== null && pos?.coords?.speed !== undefined && Number.isFinite(Number(pos.coords.speed))
              ? Math.round(Number(pos.coords.speed) * 3.6)
              : undefined,
          source,
          capturedAt: Number(pos?.timestamp) || Date.now(),
        };

        if (!isValidBrowserReading(candidate)) {
          return;
        }

        validSamples.push(candidate);
        const bestSoFar = selectBestGpsSample(validSamples);
        if (typeof onSample === 'function') {
          onSample({
            best: bestSoFar,
            latest: candidate,
            samplesCount: validSamples.length,
            maxSamples: profile.maxSamples,
          });
        }

        if (bestSoFar.accuracy <= profile.preferredStopAccuracy) {
          finishWithBest('preferred_accuracy_reached');
          return;
        }

        if (validSamples.length >= profile.maxSamples) {
          finishWithBest('max_samples_reached');
          return;
        }

        if (windowTimerId === null) {
          windowTimerId = setTimeout(() => {
            finishWithBest('sample_window_elapsed');
          }, profile.sampleWindowMs);
        }
      },
      (geoErr) => {
        if (settled) return;
        const mapped = formatGeolocationError(geoErr, profile);
        // If permission was explicitly denied, fail immediately even if an earlier fix existed
        if (mapped.code === 'PERMISSION_DENIED') {
          fail(mapped);
          return;
        }
        // If we already captured at least 1 valid sample before a later timeout/blip, return best sample
        if (validSamples.length > 0) {
          finishWithBest('fallback_to_best_collected_sample');
          return;
        }
        fail(mapped);
      },
      {
        enableHighAccuracy: Boolean(enableHighAccuracy),
        timeout: Number(timeout) || 15000,
        maximumAge: Number.isFinite(Number(maximumAge)) ? Number(maximumAge) : 0,
      }
    );
  });
}
