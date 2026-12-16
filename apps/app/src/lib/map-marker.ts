export const MAP_WIDTH = 390;
export const MAP_HEIGHT = 486;

const TOUCH_SIZE = 28;

type Percent = `${number}%`;

export interface MarkerTouchArea {
  left: Percent;
  top: Percent;
  width: Percent;
  height: Percent;
}

function percent(value: number, whole: number): Percent {
  return `${Math.round((value / whole) * 10_000) / 100}%`;
}

export function markerTouchArea(x: number, y: number): MarkerTouchArea {
  return {
    left: percent(x - TOUCH_SIZE / 2, MAP_WIDTH),
    top: percent(y - TOUCH_SIZE / 2, MAP_HEIGHT),
    width: percent(TOUCH_SIZE, MAP_WIDTH),
    height: percent(TOUCH_SIZE, MAP_HEIGHT),
  };
}
