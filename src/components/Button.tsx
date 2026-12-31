import { useRef, useState, type Ref } from 'react';
import {
  Animated,
  Platform,
  Text,
  type PressableProps,
  type View,
} from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { LinkPressable } from '@/components/LinkPressable';
import { useTheme } from '@/hooks/useTheme';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'quiet' | 'hero';
  selected?: boolean;
  compact?: boolean;
  ref?: Ref<View>;
};

export function Button({
  label,
  icon,
  variant = 'primary',
  selected = false,
  compact = false,
  disabled,
  accessibilityRole = 'button',
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  ...props
}: Props) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const { colors, botanical } = theme;
  const foreground = disabled
    ? colors.muted
    : variant === 'primary'
      ? colors.onPrimary
      : variant === 'hero'
        ? theme.brand.forest
        : selected
          ? colors.primary
          : colors.text;
  const background =
    variant === 'primary'
      ? hovered
        ? colors.primaryPressed
        : colors.primary
      : variant === 'hero'
        ? theme.brand.ivory
        : selected
          ? botanical.leafTint
          : hovered
            ? colors.subtle
            : variant === 'secondary'
              ? colors.surface
              : 'transparent';

  function animateScale(toValue: number) {
    Animated.spring(scale, {
      toValue,
      speed: 36,
      bounciness: 4,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }

  return (
    <Animated.View style={{ alignSelf: 'flex-start', transform: [{ scale }] }}>
      <LinkPressable
        {...props}
        accessibilityRole={accessibilityRole}
        accessibilityState={{
          ...props.accessibilityState,
          disabled: disabled ?? undefined,
        }}
        disabled={disabled}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onHoverIn={(event) => {
          setHovered(true);
          onHoverIn?.(event);
        }}
        onHoverOut={(event) => {
          setHovered(false);
          onHoverOut?.(event);
        }}
        onPressIn={(event) => {
          if (!disabled) animateScale(0.97);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          animateScale(1);
          onPressOut?.(event);
        }}
        style={({ pressed }) => ({
          alignSelf: 'flex-start',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          maxWidth: '100%',
          gap: compact ? 6 : theme.spacing.sm,
          minHeight: compact ? 36 : theme.layout.controlHeight,
          paddingHorizontal: compact ? 12 : variant === 'quiet' ? 12 : 18,
          paddingVertical: compact ? 6 : theme.spacing.sm,
          borderRadius: compact ? 999 : theme.borders.control,
          backgroundColor: disabled
            ? colors.subtle
            : variant === 'primary' && pressed
              ? colors.primaryPressed
              : (variant === 'quiet' || variant === 'secondary') && pressed
                ? colors.subtle
                : background,
          borderWidth: 1,
          borderColor:
            variant === 'primary'
              ? colors.primary
              : variant === 'secondary'
                ? selected
                  ? colors.primary
                  : hovered
                    ? colors.primary
                    : colors.border
                : selected
                  ? colors.border
                  : 'transparent',
          outlineStyle: focused ? 'solid' : undefined,
          outlineWidth: focused ? 2 : undefined,
          outlineColor: focused
            ? variant === 'hero'
              ? theme.brand.gold
              : colors.focus
            : undefined,
          outlineOffset: focused ? 2 : undefined,
        })}
      >
        {icon && (
          <Icon name={icon} size={compact ? 15 : 18} color={foreground} />
        )}
        <Text
          style={[
            compact ? theme.typography.detail : theme.typography.label,
            {
              color: foreground,
              fontWeight: '600',
              flexShrink: 1,
            },
          ]}
        >
          {label}
        </Text>
      </LinkPressable>
    </Animated.View>
  );
}
