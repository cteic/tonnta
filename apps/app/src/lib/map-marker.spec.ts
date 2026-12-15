import { describe, expect, it } from 'vitest';

import { markerTouchArea } from './map-marker';

describe('map marker touch area', () => {
  it('centres a 28 unit square on the marker, as a share of the map', () => {
    expect(markerTouchArea(195, 243)).toEqual({
      left: '46.41%',
      top: '47.12%',
      width: '7.18%',
      height: '5.76%',
    });
  });

  it('keeps its size for a marker at the edge of the map', () => {
    const area = markerTouchArea(0, 486);
    expect(area.left).toBe('-3.59%');
    expect(area.top).toBe('97.12%');
    expect(area.width).toBe('7.18%');
  });
});
