import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      },
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

export function LivingCanopy({
  variant = 'ambient',
}: {
  variant?: 'ambient' | 'hero' | 'sidebar';
}) {
  const { theme } = useTheme();
  const { tablet } = useLayout();
  const reduced = useReducedMotion();
  const primarySway = useRef(new Animated.Value(0)).current;
  const secondarySway = useRef(new Animated.Value(0)).current;
  const leafDrift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      primarySway.setValue(0);
      secondarySway.setValue(0);
      leafDrift.setValue(0);
      return;
    }

    const useNative = Platform.OS !== 'web';
    const boughLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(primarySway, {
          toValue: 1,
          duration: 4600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(primarySway, {
          toValue: -1,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(primarySway, {
          toValue: 0,
          duration: 4400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );

    const twigLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(secondarySway, {
          toValue: -1,
          duration: 3400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(secondarySway, {
          toValue: 1,
          duration: 3900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(secondarySway, {
          toValue: 0,
          duration: 3300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );

    const driftLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(leafDrift, {
          toValue: 1,
          duration: 7200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(leafDrift, {
          toValue: 0,
          duration: 7200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
    );

    boughLoop.start();
    twigLoop.start();
    driftLoop.start();
    return () => {
      boughLoop.stop();
      twigLoop.stop();
      driftLoop.stop();
    };
  }, [leafDrift, primarySway, reduced, secondarySway]);

  const { botanical } = theme;
  const boughRotate = primarySway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-2.2deg', '2.4deg'],
  });
  const boughShiftY = primarySway.interpolate({
    inputRange: [-1, 1],
    outputRange: [-3, 4],
  });
  const twigRotate = secondarySway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-3.4deg', '3.1deg'],
  });
  const twigShiftX = secondarySway.interpolate({
    inputRange: [-1, 1],
    outputRange: [-4, 4],
  });
  const driftX = leafDrift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -18],
  });
  const driftY = leafDrift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 14],
  });
  const driftRotate = leafDrift.interpolate({
    inputRange: [0, 1],
    outputRange: ['-8deg', '14deg'],
  });

  if (variant === 'sidebar') {
    return (
      <View
        pointerEvents="none"
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={styles.sidebarWrap}
      >
        <Animated.View
          style={{
            transform: [{ translateX: twigShiftX }, { rotate: boughRotate }],
          }}
        >
          <Svg width={210} height={116} viewBox="0 0 210 116">
            <G opacity={0.34}>
              <Path
                d="M-8 112 C 34 94, 72 78, 132 48 C 158 35, 180 22, 198 8"
                stroke={botanical.barkLight}
                strokeWidth={3.2}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M58 84 C 74 62, 92 48, 118 40"
                stroke={botanical.barkLight}
                strokeWidth={1.8}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M116 40 C 122 26, 138 22, 148 30 C 138 40, 124 44, 116 40 Z"
                fill={botanical.leafMid}
              />
              <Path
                d="M142 43 C 154 31, 171 31, 180 41 C 167 50, 151 49, 142 43 Z"
                fill={botanical.leafBright}
              />
              <Path
                d="M84 68 C 88 53, 102 48, 112 56 C 102 66, 91 70, 84 68 Z"
                fill={botanical.sapGold}
                opacity={0.75}
              />
              <Path
                d="M174 23 C 182 10, 197 8, 204 17 C 194 27, 181 28, 174 23 Z"
                fill={botanical.leafMid}
              />
            </G>
          </Svg>
        </Animated.View>
      </View>
    );
  }

  const isHero = variant === 'hero';
  const topOpacity = isHero ? (tablet ? 0.36 : 0.2) : 0.22;

  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View
        style={[
          styles.topRightBranch,
          !tablet && { right: -78, top: -28 },
          {
            opacity: topOpacity,
            transform: [{ translateY: boughShiftY }, { rotate: boughRotate }],
          },
        ]}
      >
        <Svg
          width={isHero ? 340 : 270}
          height={isHero ? 210 : 168}
          viewBox="0 0 340 210"
        >
          <Path
            d="M352 -6 C 288 18, 234 44, 168 86 C 132 108, 96 126, 56 138"
            stroke={botanical.barkMid}
            strokeWidth={5.2}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M248 39 C 224 68, 198 94, 162 118"
            stroke={botanical.barkLight}
            strokeWidth={2.8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M196 68 C 166 62, 136 66, 108 80"
            stroke={botanical.barkLight}
            strokeWidth={2.1}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M168 86 C 150 72, 148 52, 162 42 C 176 54, 178 72, 168 86 Z"
            fill={botanical.leafDeep}
          />
          <Path
            d="M132 107 C 112 96, 106 78, 118 66 C 134 76, 140 93, 132 107 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M94 126 C 74 120, 65 104, 74 90 C 90 97, 99 112, 94 126 Z"
            fill={botanical.leafBright}
          />
          <Path
            d="M58 138 C 38 142, 24 132, 28 117 C 44 118, 56 127, 58 138 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M162 118 C 146 132, 128 132, 120 119 C 134 109, 150 110, 162 118 Z"
            fill={botanical.sapGold}
            opacity={0.82}
          />
          <Path
            d="M214 54 C 202 38, 206 20, 221 14 C 231 28, 227 44, 214 54 Z"
            fill={botanical.leafBright}
          />
          <Circle cx={146} cy={98} r={3.5} fill={botanical.sapGold} />
          <Circle cx={198} cy={72} r={3} fill={botanical.sapGold} />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.secondaryTwig,
          {
            opacity: isHero ? 0.42 : 0.18,
            transform: [{ translateX: twigShiftX }, { rotate: twigRotate }],
          },
        ]}
      >
        <Svg width={200} height={130} viewBox="0 0 200 130">
          <Path
            d="M208 26 C 164 36, 126 54, 84 86"
            stroke={botanical.barkLight}
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M136 52 C 122 38, 124 22, 137 16 C 147 28, 145 43, 136 52 Z"
            fill={botanical.leafBright}
          />
          <Path
            d="M106 70 C 90 68, 80 55, 87 43 C 101 48, 108 59, 106 70 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M84 86 C 68 94, 53 89, 54 75 C 68 73, 79 78, 84 86 Z"
            fill={botanical.sapGold}
            opacity={0.76}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.driftingLeaf,
          {
            opacity: isHero ? 0.46 : 0.22,
            transform: [
              { translateX: driftX },
              { translateY: driftY },
              { rotate: driftRotate },
            ],
          },
        ]}
      >
        <Svg width={36} height={36} viewBox="0 0 36 36">
          <Path
            d="M6 26 C 8 12, 20 6, 30 8 C 28 20, 18 28, 6 26 Z"
            fill={botanical.leafBright}
          />
          <Path
            d="M7 25 C 14 19, 21 14, 29 9"
            stroke={botanical.barkLight}
            strokeWidth={1.2}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>

      <View style={[styles.bottomLeftRoots, { opacity: isHero ? 0.3 : 0.14 }]}>
        <Svg width={220} height={140} viewBox="0 0 220 140">
          <Path
            d="M-10 146 C 26 116, 66 96, 126 84 C 156 78, 182 78, 206 86"
            stroke={botanical.barkLight}
            strokeWidth={2.8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M36 122 C 58 96, 78 72, 92 42"
            stroke={botanical.barkLight}
            strokeWidth={1.9}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M92 42 C 84 28, 90 14, 104 12 C 110 25, 104 37, 92 42 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M70 78 C 56 72, 52 57, 62 48 C 74 55, 77 68, 70 78 Z"
            fill={botanical.leafBright}
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topRightBranch: {
    position: 'absolute',
    top: -18,
    right: -32,
  },
  secondaryTwig: {
    position: 'absolute',
    top: 46,
    right: -10,
  },
  driftingLeaf: {
    position: 'absolute',
    top: 118,
    right: 140,
  },
  bottomLeftRoots: {
    position: 'absolute',
    bottom: -10,
    left: -12,
  },
  sidebarWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
});
