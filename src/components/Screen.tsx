import { useEffect, useRef, type PropsWithChildren } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LivingCanopy, useReducedMotion } from '@/components/LivingCanopy';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';

export function Screen({
  children,
  keyboardOffset = 0,
  immersive = false,
}: PropsWithChildren<{ keyboardOffset?: number; immersive?: boolean }>) {
  const { theme } = useTheme();
  const { gutter, tablet } = useLayout();
  const reduced = useReducedMotion();
  const entrance = useRef(new Animated.Value(reduced ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      entrance.setValue(1);
      return;
    }
    Animated.timing(entrance, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [entrance, reduced]);

  const translateY = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      {!immersive && <LivingCanopy variant="ambient" />}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardOffset}
        style={{ flex: 1 }}
      >
        {immersive ? (
          <Animated.View
            role={Platform.OS === 'web' ? 'main' : undefined}
            style={{
              flex: 1,
              minWidth: 0,
              width: '100%',
              opacity: entrance,
            }}
          >
            {children}
          </Animated.View>
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: gutter,
              paddingTop: tablet ? 36 : 20,
              paddingBottom: 56,
            }}
          >
            <Animated.View
              role={Platform.OS === 'web' ? 'main' : undefined}
              style={{
                alignSelf: 'center',
                width: '100%',
                maxWidth: theme.layout.contentWidth,
                gap: tablet ? 28 : 20,
                opacity: entrance,
                transform: [{ translateY }],
              }}
            >
              {children}
            </Animated.View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
