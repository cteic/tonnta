'use client';

import { SPOTS } from '@tonnta/data';

import { NavigationMenu } from './navigation-menu';
import { useAppTheme } from './themes/theme-context';

interface SpotMenuProps {
  /** Undefined on a page that is not about one spot. */
  activeSpotId: string | undefined;
  spots?: typeof SPOTS;
  /** Each site owns its routes, so navigation is the caller's job. */
  onSelect: (spotId: string) => void;
}

/** A small nav affordance opening a panel of spots grouped by region. */
export function SpotMenu({ activeSpotId, onSelect, spots = SPOTS }: SpotMenuProps) {
  const { theme } = useAppTheme();
  const { tokens } = theme;
  const regions = [...new Set(spots.map((spot) => spot.region))];

  return (
    <NavigationMenu title="Trá" triggerLabel="Change spot" menuLabel="Choose a spot">
      {regions.map((region) => (
        <div key={region} style={{ display: 'grid', gap: 4 }}>
          <p
            style={{
              margin: '4px 6px 0',
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: tokens.textSoft,
            }}
          >
            {region}
          </p>
          {spots
            .filter((spot) => spot.region === region)
            .map((spot) => {
              const active = spot.id === activeSpotId;
              return (
                <button
                  key={spot.id}
                  type="button"
                  role="menuitemradio"
                  tabIndex={-1}
                  aria-checked={active}
                  onClick={() => {
                    onSelect(spot.id);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '10px 10px',
                    borderRadius: 10,
                    border: 'none',
                    background: active ? tokens.toggleActiveBg : undefined,
                    color: active ? tokens.toggleActiveText : tokens.text,
                    fontFamily: "'General Sans', sans-serif",
                    fontSize: 13.5,
                    fontWeight: active ? 600 : 400,
                    cursor: 'pointer',
                  }}
                >
                  {spot.name}
                </button>
              );
            })}
        </div>
      ))}
    </NavigationMenu>
  );
}
