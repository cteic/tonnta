'use client';

import type { CSSProperties, KeyboardEvent } from 'react';
import { useId, useRef, useState } from 'react';

import styles from './spot-menu.module.css';
import type { SearchableSpot } from './spot-search';
import { searchSpots } from './spot-search';
import { useAppTheme } from './themes/theme-context';

interface SpotMenuProps {
  activeSpotId: string;
  spots: readonly SearchableSpot[];
  /** Route-owned menus can remain open until the new page replaces the current one. */
  deferCloseOnSelect?: boolean;
  pendingSpotId?: string | undefined;
  /** Each site owns its routes, so navigation is the caller's job. */
  onSelect: (spotId: string) => void;
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor">
      <circle cx="6.5" cy="6.5" r="4.25" />
      <path d="m10 10 4 4" strokeLinecap="round" />
    </svg>
  );
}

/** Searchable mobile sheet and desktop dialog, kept native for modal focus and Escape. */
export function SpotMenu({
  activeSpotId,
  spots,
  deferCloseOnSelect = false,
  pendingSpotId,
  onSelect,
}: SpotMenuProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const searchId = useId();
  const resultsId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const matches = searchSpots(spots, query);
  const pendingSpot = spots.find((spot) => spot.id === pendingSpotId);
  const resultCount = matches.length === 1 ? '1 beach' : `${matches.length} beaches`;
  const regions = [...new Set(matches.map((spot) => spot.region))];
  const colours = {
    '--spot-background': tokens.bg,
    '--spot-surface': tokens.surface,
    '--spot-border': tokens.border,
    '--spot-text': tokens.text,
    '--spot-muted': tokens.textSoft,
    '--spot-accent': tokens.accent,
    '--spot-accent-surface': tokens.accentSoftBg,
  } as CSSProperties;

  function show(): void {
    setQuery('');
    if (dialog.current === null) return;
    dialog.current.showModal();
    setOpen(true);
    input.current?.focus({ preventScroll: true });
    if (results.current !== null) results.current.scrollTop = 0;
  }

  function close(): void {
    dialog.current?.close();
  }

  function go(spotId: string): void {
    if (pendingSpot !== undefined) return;
    if (spotId === activeSpotId || !deferCloseOnSelect) close();
    if (spotId !== activeSpotId) onSelect(spotId);
  }

  function clear(): void {
    setQuery('');
    input.current?.focus({ preventScroll: true });
  }

  function resultButtons(): HTMLButtonElement[] {
    return Array.from(
      results.current?.querySelectorAll<HTMLButtonElement>('[data-spot-result]') ?? []
    );
  }

  function onInputKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && matches.length === 1) {
      const match = matches[0];
      if (match !== undefined) {
        event.preventDefault();
        go(match.id);
      }
    } else if (event.key === 'ArrowDown') {
      const first = resultButtons()[0];
      if (first !== undefined) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function onResultKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const buttons = resultButtons();
    const at = buttons.indexOf(event.currentTarget);
    if (at < 0) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && at === 0) input.current?.focus();
    else buttons[at + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  }

  return (
    <div style={colours}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={show}
      >
        <SearchIcon />
        Change beach
      </button>
      <dialog
        ref={dialog}
        className={styles.sheet}
        aria-labelledby={titleId}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        <div className={styles.controls}>
          <div className={styles.heading}>
            <h2 id={titleId}>Find a beach</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close beach search"
              onClick={close}
            >
              ×
            </button>
          </div>
          <div className={styles.field}>
            <SearchIcon />
            <label htmlFor={searchId} className={styles.visuallyHidden}>
              Search by beach, county or Irish name
            </label>
            <input
              ref={input}
              id={searchId}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              readOnly={pendingSpot !== undefined}
              placeholder="Beach, county or Irish name"
              aria-controls={resultsId}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (results.current !== null) results.current.scrollTop = 0;
              }}
              onKeyDown={onInputKey}
            />
            {query !== '' && pendingSpot === undefined ? (
              <button type="button" className={styles.clear} onClick={clear}>
                Clear
              </button>
            ) : null}
          </div>
          <p className={styles.count} role="status">
            {pendingSpot === undefined ? resultCount : `Loading ${pendingSpot.name} forecast…`}
          </p>
        </div>
        <div
          id={resultsId}
          ref={results}
          className={styles.results}
          aria-busy={pendingSpot !== undefined}
        >
          {regions.map((region) => (
            <section key={region}>
              <h3>{region}</h3>
              <ul>
                {matches
                  .filter((spot) => spot.region === region)
                  .map((spot) => {
                    const active = spot.id === activeSpotId;
                    return (
                      <li key={spot.id}>
                        <button
                          type="button"
                          className={styles.result}
                          aria-disabled={pendingSpot !== undefined ? true : undefined}
                          aria-current={active ? 'true' : undefined}
                          data-spot-result
                          onClick={() => go(spot.id)}
                          onKeyDown={onResultKey}
                        >
                          <span>
                            <strong>{spot.name}</strong>
                            {spot.irishName === undefined ? null : (
                              <span className={styles.irish} lang="ga">
                                {spot.irishName}
                              </span>
                            )}
                          </span>
                          {active ? (
                            <span className={styles.current}>✓ Current</span>
                          ) : (
                            <span aria-hidden="true" className={styles.chevron}>
                              ›
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
          {!matches.length ? (
            <div className={styles.empty}>
              <strong>No beaches found</strong>
              <p>Try another name or county.</p>
              <button type="button" className={styles.clear} onClick={clear}>
                Clear search
              </button>
            </div>
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
