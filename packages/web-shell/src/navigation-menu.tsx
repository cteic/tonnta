'use client';

import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { useId, useLayoutEffect, useRef, useState } from 'react';

import type { ThemeTokens } from './themes/registry';
import { useAppTheme } from './themes/theme-context';

interface MenuAnchor {
  right: number;
  bottom: number;
}

export function menuBounds(anchor: MenuAnchor, width: number, height: number) {
  const panelWidth = Math.min(288, width - 24);
  const top = Math.max(12, Math.min(anchor.bottom + 8, height - 160));
  return {
    width: panelWidth,
    left: Math.max(12, Math.min(anchor.right - panelWidth, width - panelWidth - 12)),
    top,
    maxHeight: height - top - 12,
  };
}

interface MenuTriggerProps {
  ref: RefObject<HTMLButtonElement | null>;
  open: boolean;
  menuId: string;
  label: string | undefined;
  tokens: ThemeTokens;
  onToggle: () => void;
  children: ReactNode;
}

function MenuTrigger({ ref, open, menuId, label, tokens, onToggle, children }: MenuTriggerProps) {
  return (
    <button
      ref={ref}
      type="button"
      aria-expanded={open}
      aria-haspopup="menu"
      aria-controls={open ? menuId : undefined}
      aria-label={label}
      onClick={onToggle}
      style={{
        padding: '6px 14px',
        borderRadius: 999,
        border: '1px solid ' + tokens.border,
        background: open ? tokens.toggleActiveBg : tokens.surface,
        color: open ? tokens.toggleActiveText : tokens.textSoft,
        fontFamily: "'General Sans', sans-serif",
        fontSize: 13,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

interface MenuPanelProps {
  ref: RefObject<HTMLDivElement | null>;
  id: string;
  label: string;
  tokens: ThemeTokens;
  onPick: () => void;
  children: ReactNode;
}

function MenuPanel({ ref, id, label, tokens, onPick, children }: MenuPanelProps) {
  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-label={label}
      className="tonnta-navigation-menu"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('button')) onPick();
      }}
      style={{
        position: 'fixed',
        zIndex: 40,
        display: 'grid',
        gridAutoRows: 'max-content',
        gridTemplateColumns: 'minmax(0, 1fr)',
        boxSizing: 'border-box',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        gap: 4,
        padding: 10,
        borderRadius: 16,
        background: tokens.menuSurface ?? tokens.surface,
        border: '1px solid ' + tokens.border,
        boxShadow: '0 14px 36px rgba(4,12,16,0.25)',
      }}
    >
      <style>{`
            .tonnta-navigation-menu button { background: transparent; overflow-wrap: anywhere; }
            .tonnta-navigation-menu button:is(:hover,:focus-visible)[aria-checked="false"] {background: ${tokens.accentSoftBg}; }
            .tonnta-navigation-menu button:focus-visible { outline-color: ${tokens.accent}; }
          `}</style>
      {children}
    </div>
  );
}

interface NavigationMenuProps {
  title: string;
  triggerLabel?: string;
  menuLabel: string;
  children: ReactNode;
}

export function NavigationMenu({ title, triggerLabel, menuLabel, children }: NavigationMenuProps) {
  const {
    theme: { tokens },
  } = useAppTheme();
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const button = trigger.current;
    const menu = panel.current;
    if (!open || !button || !menu) return undefined;
    function place() {
      if (!button || !menu) return;
      const bounds = menuBounds(
        button.getBoundingClientRect(),
        document.documentElement.clientWidth,
        window.innerHeight
      );
      Object.assign(menu.style, {
        left: bounds.left + 'px',
        top: bounds.top + 'px',
        width: bounds.width + 'px',
        maxHeight: bounds.maxHeight + 'px',
      });
    }
    function dismiss(event: Event) {
      if (
        event.target instanceof Node &&
        !menu?.contains(event.target) &&
        !button?.contains(event.target)
      )
        setOpen(false);
    }
    place();
    const item =
      menu.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      menu.querySelector('button');
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'nearest' });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'Tab' && open) {
      close();
      return;
    }
    if (!open && (event.key === 'Home' || event.key === 'End')) return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!panel.current) {
      setOpen(true);
      return;
    }
    const items = Array.from(panel.current.querySelectorAll('button'));
    const current = items.findIndex((item) => item === document.activeElement);
    let next = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    items[(next + items.length) % items.length]?.focus();
  }

  return (
    <div onKeyDown={moveFocus}>
      <MenuTrigger
        ref={trigger}
        open={open}
        menuId={id}
        label={triggerLabel}
        tokens={tokens}
        onToggle={() => setOpen((current) => !current)}
      >
        {title}
      </MenuTrigger>
      {open && (
        <MenuPanel ref={panel} id={id} label={menuLabel} tokens={tokens} onPick={close}>
          {children}
        </MenuPanel>
      )}
    </div>
  );
}
