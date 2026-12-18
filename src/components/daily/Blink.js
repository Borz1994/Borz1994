import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const useNativeDriver = Platform.OS !== 'web';

// Legt einen pulsierenden Rahmen + Schimmer über den Inhalt, solange `active` ist.
// `fast` = überfällig: schneller und kräftiger.
export default function Blink({ active, fast = false, color, radius = 20, style, children }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      anim.stopAnimation();
      anim.setValue(0);
      return undefined;
    }
    const duration = fast ? 380 : 850;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration, easing: Easing.inOut(Easing.ease), useNativeDriver }),
        Animated.timing(anim, { toValue: 0, duration, easing: Easing.inOut(Easing.ease), useNativeDriver }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, fast, anim]);

  return (
    <View style={style}>
      {children}
      {active ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            {
              borderRadius: radius,
              borderColor: color,
              backgroundColor: `${color}1F`,
              borderWidth: fast ? 3 : 2.5,
              opacity: anim,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    pointerEvents: 'none',
  },
});
