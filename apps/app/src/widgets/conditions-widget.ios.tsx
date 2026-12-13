import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';

import { PLACEHOLDER_PROPS, type ConditionsWidgetProps } from './conditions-widget-props';

/**
 * iOS home-screen widget. The layout runs in the widget extension, not the
 * app: it may only use its props, its environment and `@expo/ui/swift-ui`.
 */
function ConditionsWidgetLayout(props: ConditionsWidgetProps, environment: WidgetEnvironment) {
  'widget';
  const medium = environment.widgetFamily === 'systemMedium';
  return (
    <VStack
      alignment="leading"
      spacing={3}
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(props.background, 'widget'),
        widgetURL('tonnta://'),
      ]}
    >
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(props.mutedColor)]}>
        {props.eyebrow.toUpperCase()}
      </Text>
      <Text
        modifiers={[
          font({ size: medium ? 34 : 28, weight: 'bold' }),
          foregroundStyle(props.headlineColor),
          lineLimit(1),
          minimumScaleFactor(0.5),
        ]}
      >
        {props.waves}
      </Text>
      {props.wind !== '' ? (
        <Text
          modifiers={[
            font({ size: 12, weight: 'medium' }),
            foregroundStyle(props.textColor),
            lineLimit(medium ? 1 : 2),
            minimumScaleFactor(0.7),
          ]}
        >
          {props.wind}
        </Text>
      ) : null}
      {medium && props.note !== '' ? (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(props.mutedColor), lineLimit(2)]}>
          {props.note}
        </Text>
      ) : null}
      <Spacer />
      <Text modifiers={[font({ size: 10 }), foregroundStyle(props.mutedColor), lineLimit(1)]}>
        {props.footer}
      </Text>
    </VStack>
  );
}

export const ConditionsWidget = createWidget(
  'TonntaConditions',
  ConditionsWidgetLayout,
  PLACEHOLDER_PROPS
);

export default ConditionsWidget;
