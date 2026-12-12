import type { WidgetTimelineEntry } from './conditions-timeline';
import type { ConditionsWidgetProps } from './conditions-widget-props';

/**
 * Web has no home-screen widget. This stub keeps the shared refresh code
 * platform-neutral; Metro picks the `.ios` and `.android` files on device.
 */
export const ConditionsWidget = {
  updateSnapshot(_props: ConditionsWidgetProps): void {},
  updateTimeline(_entries: WidgetTimelineEntry[]): void {},
  reload(): void {},
};

export default ConditionsWidget;
