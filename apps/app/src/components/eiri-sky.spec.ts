import type { ReactElement, ReactNode } from 'react';
import { createElement, isValidElement } from 'react';

import { describe, expect, it, vi } from 'vitest';

import { getSpot, solarScene } from '@tonnta/data';

interface DrawnProps {
  testID?: string;
  position?: string;
  top?: number;
  right?: number;
  bottom?: number;
  left?: number | string;
  height?: number;
  marginLeft?: number;
  overflow?: string;
  pointerEvents?: string;
  children?: ReactNode;
}

interface Measured {
  size: { width: number; height: number } | undefined;
}

const { layout } = vi.hoisted((): { layout: Measured } => ({ layout: { size: undefined } }));

vi.mock('react', async (importOriginal) => {
  const react = await importOriginal<object>();
  return {
    ...react,
    useEffect: () => undefined,
    useRef: (current: unknown) => ({ current }),
    useState: (initial: unknown) => [initial ?? layout.size, () => undefined],
  };
});
vi.mock('react-native', () => ({
  Animated: {
    Value: class {
      interpolate() {
        return this;
      }
    },
    View: 'Animated.View',
  },
  Easing: {},
}));
vi.mock('react-native-svg', () => ({
  default: 'Svg',
  Circle: 'Circle',
  ClipPath: 'ClipPath',
  Defs: 'Defs',
  G: 'G',
  LinearGradient: 'LinearGradient',
  Path: 'Path',
  RadialGradient: 'RadialGradient',
  Rect: 'Rect',
  Stop: 'Stop',
}));
vi.mock('@tonnta/ui', () => ({ YStack: 'YStack' }));
vi.mock('@/lib/use-reduce-motion', () => ({ useReduceMotion: () => false }));
vi.mock('@/lib/use-twinkle', () => ({ useTwinkle: () => 1 }));

const { EiriSea, EiriSky } = await import('./eiri-sky');

function isComponent(type: unknown): type is (props: DrawnProps) => ReactNode {
  return typeof type === 'function';
}

/** Every native element a node draws, with its own components called through. */
function drawn(node: ReactNode): ReactElement<DrawnProps>[] {
  if (Array.isArray(node)) return node.flatMap(drawn);
  if (!isValidElement<DrawnProps>(node)) return [];
  if (isComponent(node.type)) return drawn(node.type(node.props));
  return [node, ...drawn(node.props.children)];
}

function testIds(elements: ReactElement<DrawnProps>[]): string[] {
  return elements.flatMap((element) =>
    element.props.testID === undefined ? [] : [element.props.testID]
  );
}

function count(ids: string[], id: string): number {
  return ids.filter((found) => found === id).length;
}

const DONABATE = getSpot('donabate');
const NOON = new Date('2026-06-21T12:00:00Z');
const MIDNIGHT = new Date('2026-12-21T00:00:00Z');

function sky(at: Date, weather: 'clear' | 'rain' | 'snow' | undefined) {
  if (DONABATE === undefined) throw new Error('The Donabate spot is missing');
  return drawn(
    createElement(EiriSky, {
      spotId: DONABATE.id,
      scene: solarScene(at, DONABATE.latitude, DONABATE.longitude),
      sky: weather,
    })
  );
}

describe('The sky on the app hero', () => {
  it('fills its card, clips to it, and draws nothing until the card is measured', () => {
    layout.size = undefined;
    const elements = sky(NOON, 'clear');
    expect(elements).toHaveLength(1);
    expect(elements[0]?.type).toBe('YStack');
    expect(elements[0]?.props).toMatchObject({
      testID: 'eiri-sky',
      pointerEvents: 'none',
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: 'hidden',
    });
  });

  it('draws the sun by day, with no moon, stars or rain', () => {
    layout.size = { width: 360, height: 240 };
    const ids = testIds(sky(NOON, 'clear'));
    expect(count(ids, 'eiri-disc')).toBe(1);
    expect(ids).not.toContain('eiri-moon');
    expect(ids).not.toContain('eiri-star');
    expect(ids).not.toContain('coast-rain');
  });

  it('draws the moon and stars on a clear night', () => {
    layout.size = { width: 360, height: 240 };
    const ids = testIds(sky(MIDNIGHT, 'clear'));
    expect(count(ids, 'eiri-moon')).toBe(1);
    expect(count(ids, 'eiri-star')).toBeGreaterThan(0);
  });

  it('draws rain as strokes and snow as flakes, clipped to the sky', () => {
    layout.size = { width: 360, height: 240 };
    const rain = sky(NOON, 'rain');
    const fall = rain.find((element) => element.props.testID === 'coast-rain');
    expect(fall?.type).toBe('YStack');
    expect(fall?.props).toMatchObject({ position: 'absolute', overflow: 'hidden' });
    expect(drawn(fall).filter((element) => element.type === 'Path')).toHaveLength(74);
    const snow = sky(NOON, 'snow').find((element) => element.props.testID === 'coast-snow');
    expect(drawn(snow).filter((element) => element.type === 'Circle')).toHaveLength(74);
    expect(testIds(sky(MIDNIGHT, 'rain'))).not.toContain('eiri-star');
  });
});

describe('The sea on the app hero', () => {
  function sea(storm: boolean) {
    return drawn(
      createElement(EiriSea, { night: false, storm, hour: undefined, colour: '#123456' })
    );
  }

  it('sits along the bottom of the card and clips what dips under it', () => {
    const elements = sea(false);
    expect(elements[0]?.type).toBe('YStack');
    expect(elements[0]?.props).toMatchObject({
      testID: 'eiri-sea',
      pointerEvents: 'none',
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      overflow: 'hidden',
    });
    const waterline = elements.find(
      (element) => element.type === 'YStack' && element.props.height === 94
    );
    expect(waterline?.props).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 35,
      overflow: 'hidden',
    });
    expect(testIds(drawn(waterline))).toEqual(['coast-buoy', 'coast-seal', 'coast-porpoise']);
    const marks = elements.filter(
      (element) => element.type === 'YStack' && element.props.left === '75%'
    );
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark.props).toMatchObject({ position: 'absolute', marginLeft: -32, bottom: -13 });
    }
  });

  it('keeps the buoy and hides the seal and porpoise in a storm', () => {
    const ids = testIds(sea(true));
    expect(ids).toContain('coast-buoy');
    expect(ids).not.toContain('coast-seal');
    expect(ids).not.toContain('coast-porpoise');
  });
});
