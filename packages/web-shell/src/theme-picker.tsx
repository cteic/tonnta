'use client';

import { NavigationMenu } from './navigation-menu';
import { THEMES } from './themes/registry';
import { useAppTheme } from './themes/theme-context';

/**
 * Cuma — the look picker. A small nav affordance opening an inline panel;
 * choosing a theme applies instantly and persists per device.
 */
export function ThemePicker() {
  const { theme, setThemeId } = useAppTheme();
  const { tokens } = theme;
  return (
    <NavigationMenu title="Cuma" menuLabel="Choose a look">
      {THEMES.map((option) => {
        const active = option.id === theme.id;
        return (
          <button
            key={option.id}
            type="button"
            role="menuitemradio"
            tabIndex={-1}
            aria-checked={active}
            onClick={() => {
              setThemeId(option.id);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: 12,
              border: `1px solid ${active ? tokens.accentBorder : 'transparent'}`,
              background: active ? tokens.accentSoftBg : undefined,
              cursor: 'pointer',
            }}
          >
            <span aria-hidden style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
              {option.swatch.map((colour) => (
                <i
                  key={colour}
                  style={{
                    width: 12,
                    height: 22,
                    borderRadius: 3,
                    background: colour,
                    display: 'inline-block',
                  }}
                />
              ))}
            </span>
            <span>
              <b
                style={{
                  display: 'block',
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: tokens.text,
                }}
              >
                {option.name}
              </b>
              <span style={{ display: 'block', fontSize: 11.5, color: tokens.textSoft }}>
                {option.description}
              </span>
            </span>
          </button>
        );
      })}
    </NavigationMenu>
  );
}
