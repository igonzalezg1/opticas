import { useEffect, useState } from 'react';
import { Animated, Easing, StyleProp, useAnimatedValue, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { duration, paletteMode, useReduceMotion } from '../../theme';
import { styles } from './skeleton.styles';

interface Props {
  style?: StyleProp<ViewStyle>;
}

/** Bloque de carga con un brillo lineal suave (1.4 s en bucle). */
export function Skeleton({ style }: Props) {
  const progress = useAnimatedValue(0);
  const [width, setWidth] = useState(0);
  const reduce = useReduceMotion();

  useEffect(() => {
    if (reduce || !width) return;
    const shine = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: duration.skeleton,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    shine.start();
    return () => shine.stop();
  }, [progress, reduce, width]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, width],
  });

  return (
    <View
      style={[styles.block, style]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {reduce ? null : (
        <Animated.View style={[styles.shine, { transform: [{ translateX }] }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                <Stop
                  offset="0.5"
                  stopColor="#FFFFFF"
                  stopOpacity={paletteMode() === 'dark' ? 0.08 : 0.65}
                />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#shine)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}
