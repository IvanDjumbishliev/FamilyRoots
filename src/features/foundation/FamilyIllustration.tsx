import {
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  View,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { Type } from '@/components/Type';
import { useTheme } from '@/hooks/useTheme';

const oakLeaf =
  'M0 0C5-5 0-9 5-11C9-13 9-7 12-10C14-13 12-18 17-17C20-17 19-13 22-16C24-20 29-20 34-21C34-15 33-11 29-9C26-7 31-6 28-3C25 0 21-4 18-1C16 1 19 3 15 5C11 7 9 2 6 3Z';
const crown = [
  [42, 105, -155],
  [51, 91, -112],
  [65, 75, -153],
  [78, 64, -103],
  [89, 49, -140],
  [112, 43, -86],
  [124, 56, -19],
  [141, 45, -140],
  [151, 34, -85],
  [171, 33, -120],
  [184, 27, -72],
  [197, 38, -27],
  [214, 50, -75],
  [235, 60, -37],
  [255, 61, -99],
  [270, 69, -56],
  [285, 82, -11],
  [298, 97, -64],
  [314, 106, 4],
  [318, 117, 40],
  [307, 135, 23],
  [275, 136, 36],
  [240, 110, 30],
  [223, 104, -5],
  [139, 101, 156],
  [118, 119, 134],
  [82, 133, 171],
  [56, 122, 173],
];
const lockets = [
  [72, 103],
  [120, 71],
  [181, 56],
  [243, 73],
  [290, 109],
];

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window.matchMedia === 'function') {
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReduced(preference.matches);
      const update = () => setReduced(preference.matches);
      preference.addEventListener('change', update);
      return () => preference.removeEventListener('change', update);
    }

    let active = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

export function HeirloomEntrance({ children }: PropsWithChildren) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    progress.setValue(reduced ? 1 : 0);
    if (reduced) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [10, 0],
            }),
          },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function HeirloomHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.md,
      }}
    >
      <View
        style={{
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 260,
          minWidth: 0,
          gap: theme.spacing.xs,
        }}
      >
        <Type
          variant="display"
          accessibilityRole="header"
          aria-level={1}
          style={{
            fontSize: theme.typography.title.fontSize,
            lineHeight: theme.typography.title.lineHeight,
          }}
        >
          {title}
        </Type>
        {description && <Type tone="muted">{description}</Type>}
      </View>
      {action}
    </View>
  );
}

export function BranchEngraving({ color }: { color: string }) {
  return (
    <Svg
      viewBox="0 0 160 110"
      width="100%"
      height="100%"
      aria-hidden
      accessible={Platform.OS === 'web' ? undefined : false}
    >
      <Path
        d="M157 1C117 19 64 18 29 92M117 17Q103 44 105 74M86 29Q56 28 26 40M63 47Q67 65 50 91"
        fill="none"
        stroke={color}
        strokeWidth="1.5"
      />
      {[
        [26, 40, -160],
        [28, 92, 155],
        [49, 92, 120],
        [105, 74, 58],
        [91, 44, 114],
        [112, 25, -175],
        [135, 11, -159],
      ].map(([x, y, angle]) => (
        <Path
          key={x}
          d={oakLeaf}
          transform={`translate(${x} ${y}) rotate(${angle}) scale(.7)`}
          fill={color}
        />
      ))}
    </Svg>
  );
}

export function FamilyIllustration() {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const sway = useRef(new Animated.Value(0)).current;
  const { ivory, gold } = theme.brand;

  useEffect(() => {
    sway.setValue(0);
    if (reduced) return;
    const step = (toValue: number) =>
      Animated.timing(sway, {
        toValue,
        duration: 3300,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: false,
        isInteraction: false,
      });
    const loop = Animated.loop(Animated.sequence([step(1), step(-1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [reduced, sway]);

  return (
    <View
      pointerEvents="none"
      style={{ width: '100%', height: '100%', justifyContent: 'center' }}
    >
      <Svg
        viewBox="0 0 360 224"
        width="100%"
        height="100%"
        aria-hidden
        accessible={Platform.OS === 'web' ? undefined : false}
      >
        <Ellipse
          cx="180"
          cy="120"
          rx="151"
          ry="99"
          fill={ivory}
          opacity={0.05}
        />
        <Ellipse
          cx="180"
          cy="120"
          rx="151"
          ry="99"
          stroke={ivory}
          strokeDasharray="1 5"
          opacity={0.35}
          fill="none"
        />
        <Path
          d="M46 206Q180 194 315 206M68 215Q180 207 292 215"
          stroke={ivory}
          opacity={0.24}
          fill="none"
        />
        <Path
          d="M156 186C171 165 166 143 160 131C142 113 124 102 95 101C79 100 59 104 48 110C67 93 98 92 116 96C128 98 140 104 151 111C140 89 128 72 105 57C132 66 148 89 163 106C165 78 181 59 193 33C188 66 175 90 181 114C195 95 215 78 247 70C224 83 206 99 200 114C233 102 268 93 308 109C270 101 238 113 212 129C196 141 193 170 204 187C220 193 249 190 288 203C253 197 231 204 210 198C223 208 242 207 250 215C224 212 208 208 188 197C181 202 186 212 196 218C177 214 169 209 171 198C143 203 136 211 107 216C128 209 134 202 146 196C118 198 107 191 73 202C105 184 131 194 156 186Z"
          fill={gold}
        />
        <Path
          d="M91 197C128 186 157 203 177 173C187 156 178 140 173 121C167 101 172 82 182 66M131 207C162 195 181 194 184 173M190 188C208 202 232 194 255 198M169 146Q162 123 143 113Q117 96 87 99M191 158Q192 133 210 121Q245 104 270 105M179 133Q187 112 209 94M184 171Q197 167 193 158Q185 148 181 158Z"
          stroke={ivory}
          strokeWidth="1.3"
          strokeLinecap="round"
          fill="none"
          opacity={0.66}
        />
      </Svg>
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          transform: [
            {
              rotate: sway.interpolate({
                inputRange: [-1, 1],
                outputRange: ['-1.1deg', '1.1deg'],
              }),
            },
          ],
        }}
      >
        <Svg
          viewBox="0 0 360 224"
          width="100%"
          height="100%"
          aria-hidden
          accessible={Platform.OS === 'web' ? undefined : false}
        >
          <Path
            d="M56 103Q70 81 97 82Q97 59 123 51M121 70Q148 66 159 39M181 62Q185 36 208 26M211 93Q215 67 250 55M264 106Q279 78 300 82M279 108Q304 105 324 122"
            stroke={ivory}
            opacity={0.55}
            strokeWidth="1.2"
            fill="none"
          />
          {crown.map(([x, y, angle], index) => (
            <Path
              key={x}
              d={oakLeaf}
              transform={`translate(${x} ${y}) rotate(${angle}) scale(${index % 2 ? 0.72 : 0.92})`}
              fill={index % 3 ? ivory : gold}
              opacity={index % 3 ? 0.53 : 0.94}
            />
          ))}
          {lockets.map(([x, y]) => (
            <G key={x} transform={`translate(${x} ${y})`}>
              <Path
                d="M0 25Q-24 24-28 4Q-9 9 0 25Q12 8 28 4Q24 23 0 25Z"
                fill={ivory}
                opacity={0.65}
              />
              <Ellipse
                rx="15"
                ry="21"
                fill={theme.brand.forest}
                stroke={gold}
                strokeWidth="2"
              />
              <Ellipse
                rx="11.5"
                ry="17.5"
                fill="none"
                stroke={ivory}
                opacity={0.55}
              />
              <Path
                d="M-1 0C-8-2-7-10-2-12C4-14 7-8 5-5L8-2L5 0L4 4Q9 6 10 12Q0 17-10 12Q-10 7-3 5Z"
                fill={ivory}
                opacity={0.89}
              />
            </G>
          ))}
          {[
            [150, 111],
            [213, 108],
            [182, 135],
          ].map(([x, y]) => (
            <G key={x} transform={`translate(${x} ${y})`}>
              <Circle r="7" fill={gold} stroke={ivory} strokeWidth=".8" />
              <Path
                d="M-3 0H3M0-3V3"
                stroke={theme.brand.forest}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </G>
          ))}
        </Svg>
      </Animated.View>
    </View>
  );
}
