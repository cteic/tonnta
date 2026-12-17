'use client';

import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';

import { useAppTheme } from '@tonnta/web-shell';

import type { AlertThresholds } from '@/lib/alerts';
import {
  ALERT_LIMITS_STORAGE_KEY,
  alertOffCopy,
  alertOnCopy,
  buildSubscribePayload,
  DEFAULT_ALERT_THRESHOLDS,
  detectAlertSupport,
  formatWaveLimit,
  formatWindLimit,
  parseStoredAlertThresholds,
  serializeAlertThresholds,
  urlBase64ToUint8Array,
  WAVE_LIMIT_OPTIONS_M,
  WIND_LIMIT_OPTIONS_KMH,
} from '@/lib/alerts';
import { ALERTS_URL, VAPID_PUBLIC_KEY } from '@/lib/site';

/**
 * Alert opt-in: one switch, no account. The push subscription endpoint is
 * the identity; the worker checks the forecast hourly and sends the first
 * daylight hour that meets the visitor's own wave and wind limits.
 */

type AlertState =
  'checking' | 'unsupported' | 'ios-install' | 'off' | 'working' | 'on' | 'denied' | 'error';

async function readyServiceWorker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

function readStoredThresholds(): AlertThresholds | undefined {
  try {
    return parseStoredAlertThresholds(window.localStorage.getItem(ALERT_LIMITS_STORAGE_KEY));
  } catch {
    return undefined;
  }
}

function storeThresholds(thresholds: AlertThresholds): void {
  try {
    window.localStorage.setItem(ALERT_LIMITS_STORAGE_KEY, serializeAlertThresholds(thresholds));
  } catch {
    // Storage can be full or blocked; the subscription on the server still holds the limits.
  }
}

export interface AlertCardProps {
  spotId: string;
  spotName: string;
}

export function AlertCard({ spotId, spotName }: AlertCardProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const [state, setState] = useState<AlertState>('checking');
  const [thresholds, setThresholds] = useState<AlertThresholds>(DEFAULT_ALERT_THRESHOLDS);
  const [saved, setSaved] = useState<AlertThresholds>(DEFAULT_ALERT_THRESHOLDS);

  useEffect(() => {
    const stored = readStoredThresholds();
    if (stored !== undefined) {
      setThresholds(stored);
      setSaved(stored);
    }
    const support = detectAlertSupport(navigator, window, navigator.userAgent);
    if (support === 'ios-needs-install') {
      setState('ios-install');
      return;
    }
    if (support === 'unsupported') {
      setState('unsupported');
      return;
    }
    readyServiceWorker()
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setState(subscription === null ? 'off' : 'on'))
      .catch(() => setState('error'));
  }, []);

  async function save(): Promise<void> {
    const chosen = thresholds;
    setState('working');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState('denied');
        return;
      }
      const registration = await readyServiceWorker();
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        }));
      const payload = buildSubscribePayload(subscription.toJSON(), spotId, chosen);
      if (payload === undefined) {
        throw new Error('malformed subscription');
      }
      const response = await fetch(`${ALERTS_URL}/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error(`subscribe failed: ${response.status}`);
      }
      storeThresholds(chosen);
      setSaved(chosen);
      setState('on');
    } catch {
      setState('error');
    }
  }

  async function disable(): Promise<void> {
    setState('working');
    try {
      const registration = await readyServiceWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription !== null) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe();
        await fetch(`${ALERTS_URL}/subscribe`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint, p256dh: 'x', auth_key: 'x' }),
        });
      }
      setState('off');
    } catch {
      setState('error');
    }
  }

  const copy: Record<AlertState, string> = {
    checking: 'Checking this browser.',
    unsupported: "This browser can't receive notifications. Chrome, Edge and Firefox can.",
    'ios-install':
      'On iPhone, add Tonnta to your home screen first (Share, then Add to Home Screen), then turn alerts on from there.',
    off: alertOffCopy(spotName, thresholds),
    working: 'Saving.',
    on: alertOnCopy(spotName, saved),
    denied:
      'Notifications are blocked for this site. Allow them in your browser settings to get alerts.',
    error: "That didn't work. Try again in a moment.",
  };

  const showLimits = state === 'off' || state === 'on' || state === 'error';

  const labelStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    fontSize: 12,
    color: tokens.textSubtle,
  };

  const selectStyle: CSSProperties = {
    padding: '8px 10px',
    borderRadius: 8,
    border: `1px solid ${tokens.border}`,
    background: tokens.surface,
    color: tokens.textSoft,
    fontSize: 14,
  };

  return (
    <section
      style={{
        background: tokens.surface,
        border: `1px solid ${tokens.border}`,
        borderRadius: 16,
        padding: 20,
        borderColor: tokens.accentBorder,
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: 11,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.14em',
          color: tokens.textSubtle,
        }}
      >
        Fógraí · Alerts
      </h2>
      <p style={{ margin: '10px 0 14px', fontSize: 14, lineHeight: 1.55, color: tokens.textMuted }}>
        {copy[state]}
      </p>
      {showLimits ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <label style={labelStyle}>
            Waves at least
            <select
              value={String(thresholds.minWaveM)}
              onChange={(event) => {
                const minWaveM = Number(event.target.value);
                setThresholds((current) => ({ ...current, minWaveM }));
              }}
              style={selectStyle}
            >
              {WAVE_LIMIT_OPTIONS_M.map((metres) => (
                <option key={metres} value={String(metres)}>
                  {formatWaveLimit(metres)}
                </option>
              ))}
            </select>
          </label>
          <label style={labelStyle}>
            Wind at most
            <select
              value={String(thresholds.maxWindKmh)}
              onChange={(event) => {
                const maxWindKmh = Number(event.target.value);
                setThresholds((current) => ({ ...current, maxWindKmh }));
              }}
              style={selectStyle}
            >
              {WIND_LIMIT_OPTIONS_KMH.map((kmh) => (
                <option key={kmh} value={String(kmh)}>
                  {formatWindLimit(kmh)}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {state === 'off' || state === 'error' ? (
        <button
          type="button"
          onClick={() => {
            void save();
          }}
          style={{
            padding: '10px 20px',
            borderRadius: 999,
            border: 'none',
            background: tokens.accent,
            color: tokens.accentContrast,
            fontFamily: "'Clash Display', sans-serif",
            fontWeight: 600,
            fontSize: 15,
            cursor: 'pointer',
          }}
        >
          Turn on alerts
        </button>
      ) : null}
      {state === 'on' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={() => {
              void save();
            }}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              border: 'none',
              background: tokens.accent,
              color: tokens.accentContrast,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Update
          </button>
          <button
            type="button"
            onClick={() => {
              void disable();
            }}
            style={{
              padding: '8px 16px',
              borderRadius: 999,
              border: `1px solid ${tokens.border}`,
              background: 'transparent',
              color: tokens.textSoft,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Turn alerts off
          </button>
        </div>
      ) : null}
    </section>
  );
}
