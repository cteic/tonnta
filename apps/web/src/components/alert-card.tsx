'use client';

import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';

import { getSpot } from '@tonnta/data';
import { useAppTheme } from '@tonnta/web-shell';

import type { AlertThresholds, StoredSubscription } from '@/lib/alerts';
import {
  ALERT_CHECK_FAILED_COPY,
  ALERT_LIMITS_STORAGE_KEY,
  alertElsewhereCopy,
  alertOffCopy,
  alertOnCopy,
  buildSubscribePayload,
  DEFAULT_ALERT_THRESHOLDS,
  detectAlertSupport,
  formatWaveLimit,
  formatWindLimit,
  limitOptions,
  lookupSubscription,
  parseStoredAlertThresholds,
  registeredStatusFor,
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

/**
 * `on` and `elsewhere` come from the worker's record for this browser:
 * alerts for this beach, or for another one. `unchecked` means a browser
 * subscription exists but the worker could not be asked; `unavailable`
 * means the browser's own push setup could not be read.
 */
type AlertStatus =
  | 'checking'
  | 'unsupported'
  | 'ios-install'
  | 'off'
  | 'on'
  | 'elsewhere'
  | 'unchecked'
  | 'unavailable'
  | 'denied';

const SAVE_FAILED = "That didn't save. Try again in a moment.";
const TURN_OFF_FAILED = "That didn't turn alerts off. Try again in a moment.";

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

function spotNameFor(spotId: string): string {
  return getSpot(spotId)?.name ?? 'another beach';
}

interface LimitPickerProps {
  thresholds: AlertThresholds;
  onChange: (thresholds: AlertThresholds) => void;
}

function LimitPicker({ thresholds, onChange }: LimitPickerProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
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
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
      <label style={labelStyle}>
        Waves at least
        <select
          value={String(thresholds.minWaveM)}
          onChange={(event) => {
            onChange({ ...thresholds, minWaveM: Number(event.target.value) });
          }}
          style={selectStyle}
        >
          {limitOptions(WAVE_LIMIT_OPTIONS_M, thresholds.minWaveM).map((metres) => (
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
            onChange({ ...thresholds, maxWindKmh: Number(event.target.value) });
          }}
          style={selectStyle}
        >
          {limitOptions(WIND_LIMIT_OPTIONS_KMH, thresholds.maxWindKmh).map((kmh) => (
            <option key={kmh} value={String(kmh)}>
              {formatWindLimit(kmh)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

interface CardButtonProps {
  label: string;
  primary: boolean;
  disabled: boolean;
  onPress: () => void;
}

function CardButton({ label, primary, disabled, onPress }: CardButtonProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      style={{
        padding: '8px 16px',
        borderRadius: 999,
        border: primary ? 'none' : `1px solid ${tokens.border}`,
        background: primary ? tokens.accent : 'transparent',
        color: primary ? tokens.accentContrast : tokens.textSoft,
        fontSize: 13,
        fontWeight: primary ? 600 : 400,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {label}
    </button>
  );
}

export interface AlertCardProps {
  spotId: string;
  spotName: string;
}

export function AlertCard({ spotId, spotName }: AlertCardProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const [status, setStatus] = useState<AlertStatus>('checking');
  const [registered, setRegistered] = useState<StoredSubscription | undefined>(undefined);
  const [thresholds, setThresholds] = useState<AlertThresholds>(DEFAULT_ALERT_THRESHOLDS);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  useEffect(() => {
    const support = detectAlertSupport(navigator, window, navigator.userAgent);
    if (support === 'ios-needs-install') {
      setStatus('ios-install');
      return;
    }
    if (support === 'unsupported') {
      setStatus('unsupported');
      return;
    }
    async function check(): Promise<void> {
      const registration = await readyServiceWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription === null) {
        setThresholds(readStoredThresholds() ?? DEFAULT_ALERT_THRESHOLDS);
        setStatus('off');
        return;
      }
      const lookup = await lookupSubscription(
        (input, init) => fetch(input, init),
        ALERTS_URL,
        subscription.endpoint
      );
      if (lookup.kind === 'found') {
        setRegistered(lookup.subscription);
        setThresholds(lookup.subscription.thresholds);
        storeThresholds(lookup.subscription.thresholds);
      } else {
        setThresholds(readStoredThresholds() ?? DEFAULT_ALERT_THRESHOLDS);
      }
      const next = registeredStatusFor(lookup, spotId);
      if (next === 'off') {
        // The worker holds nothing for this endpoint, so the browser's copy can never alert.
        await subscription.unsubscribe().catch(() => false);
      }
      setStatus(next);
    }
    check().catch(() => setStatus('unavailable'));
  }, [spotId]);

  async function save(): Promise<void> {
    const chosen = thresholds;
    setBusy(true);
    setFailure(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        if (status === 'off' || status === 'unavailable') {
          setStatus('denied');
        } else {
          setFailure(SAVE_FAILED);
        }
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
      setRegistered({ spotId, thresholds: chosen });
      setStatus('on');
    } catch {
      setFailure(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  async function disable(): Promise<void> {
    setBusy(true);
    setFailure(undefined);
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
      setRegistered(undefined);
      setStatus('off');
    } catch {
      setFailure(TURN_OFF_FAILED);
    } finally {
      setBusy(false);
    }
  }

  const registeredThresholds = registered?.thresholds ?? thresholds;
  const copy: Record<AlertStatus, string> = {
    checking: 'Checking this browser.',
    unsupported: "This browser can't receive notifications. Chrome, Edge and Firefox can.",
    'ios-install':
      'On iPhone, add Tonnta to your home screen first (Share, then Add to Home Screen), then turn alerts on from there.',
    off: alertOffCopy(spotName, thresholds),
    on: alertOnCopy(spotName, registeredThresholds),
    elsewhere: alertElsewhereCopy(
      spotNameFor(registered?.spotId ?? ''),
      spotName,
      registeredThresholds
    ),
    unchecked: ALERT_CHECK_FAILED_COPY,
    unavailable: "This browser's alert setup could not be read. Try again in a moment.",
    denied:
      'Notifications are blocked for this site. Allow them in your browser settings to get alerts.',
  };

  const canPickLimits =
    status === 'off' || status === 'on' || status === 'elsewhere' || status === 'unavailable';
  const canTurnOff = status === 'on' || status === 'elsewhere' || status === 'unchecked';
  let saveLabel: string | undefined;
  if (status === 'off' || status === 'unavailable') saveLabel = 'Turn on alerts';
  if (status === 'on') saveLabel = 'Update';
  if (status === 'elsewhere') saveLabel = `Move alerts to ${spotName}`;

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
        {copy[status]}
      </p>
      {failure !== undefined ? (
        <p role="status" style={{ margin: '0 0 14px', fontSize: 13, color: tokens.textSoft }}>
          {failure}
        </p>
      ) : null}
      {canPickLimits ? <LimitPicker thresholds={thresholds} onChange={setThresholds} /> : null}
      {saveLabel !== undefined || canTurnOff ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {saveLabel !== undefined ? (
            <CardButton
              label={busy ? 'Saving.' : saveLabel}
              primary
              disabled={busy}
              onPress={() => {
                void save();
              }}
            />
          ) : null}
          {canTurnOff ? (
            <CardButton
              label="Turn alerts off"
              primary={false}
              disabled={busy}
              onPress={() => {
                void disable();
              }}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
