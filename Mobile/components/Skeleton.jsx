import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const SHIMMER_PALETTES = {
  dark: {
    base: "#1B1E1A",
    highlight: "#2A2E28",
  },
  light: {
    base: "#E5E7E3",
    highlight: "#F3F4F2",
  },
};

/**
 * Lightweight animated shimmer skeleton compatible with React Native 0.88+.
 */
export function Skeleton({
  colorMode = "dark",
  width = "100%",
  height = 100,
  radius = 8,
  style,
}) {
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const [shimmerAnim] = useState(() => new Animated.Value(0));
  const palette = SHIMMER_PALETTES[colorMode] ?? SHIMMER_PALETTES.dark;

  useEffect(() => {
    if (measuredWidth <= 0) return;
    shimmerAnim.setValue(0);
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [measuredWidth, shimmerAnim]);

  const translateX = useMemo(
    () =>
      shimmerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-measuredWidth, measuredWidth],
      }),
    [shimmerAnim, measuredWidth]
  );

  return (
    <View
      onLayout={({ nativeEvent }) => {
        const nextWidth = nativeEvent.layout.width;
        if (nextWidth > 0 && nextWidth !== measuredWidth) {
          setMeasuredWidth(nextWidth);
        }
      }}
      style={[
        styles.container,
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: palette.base,
        },
        style,
      ]}
    >
      {measuredWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              width: measuredWidth,
              transform: [{ translateX }],
            },
          ]}
        >
          <LinearGradient
            colors={[palette.base, palette.highlight, palette.base]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
  },
});
