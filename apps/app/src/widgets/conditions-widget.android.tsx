import { createWidget } from 'expo-widgets';

import { Column, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  paddingAll,
} from '@expo/ui/jetpack-compose/modifiers';

import { PLACEHOLDER_PROPS, type ConditionsWidgetProps } from './conditions-widget-props';

/**
 * Android home-screen widget, rendered through Glance. The layout runs
 * outside the app: it may only use its props and `@expo/ui/jetpack-compose`.
 */
function ConditionsWidgetLayout(props: ConditionsWidgetProps) {
  'widget';
  return (
    <Column
      modifiers={[fillMaxSize(), background(props.background), cornerRadius(20), paddingAll(14)]}
    >
      <Text color={props.mutedColor} style={{ fontSize: 11, fontWeight: '600', letterSpacing: 1 }}>
        {props.eyebrow.toUpperCase()}
      </Text>
      <Text color={props.headlineColor} maxLines={1} style={{ fontSize: 28, fontWeight: '700' }}>
        {props.waves}
      </Text>
      {props.wind !== '' ? (
        <Text color={props.textColor} maxLines={2} style={{ fontSize: 12, fontWeight: '500' }}>
          {props.wind}
        </Text>
      ) : null}
      <Text color={props.mutedColor} maxLines={2} style={{ fontSize: 10 }}>
        {props.note}
      </Text>
      <Text color={props.mutedColor} maxLines={2} style={{ fontSize: 10 }}>
        {props.footer}
      </Text>
    </Column>
  );
}

export const ConditionsWidget = createWidget(
  'TonntaConditions',
  ConditionsWidgetLayout,
  PLACEHOLDER_PROPS
);

export default ConditionsWidget;
