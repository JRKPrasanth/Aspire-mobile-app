import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  useAnimatedReaction,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

/**
 * ReanimatedExample Component
 * Demonstrates smooth animations using react-native-reanimated
 * Includes: Scale animation, rotation, and gesture-based animations
 */
export const ReanimatedExample: React.FC = () => {
  // Shared values for animations
  const scale = useSharedValue(1);
  const rotation = useSharedValue(0);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  // Animated styles
  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { scale: scale.value },
        { rotate: `${rotation.value}deg` },
        { translateX: translateX.value },
        { translateY: translateY.value },
      ],
    };
  });

  // Gesture handler for drag animation
  const gesture = Gesture.Pan()
    .onChange((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY;
    })
    .onEnd(() => {
      translateX.value = withTiming(0, { duration: 300 });
      translateY.value = withTiming(0, { duration: 300 });
    });

  // Function to trigger scale animation
  const handleScaleAnimation = () => {
    scale.value = withTiming(1.3, {
      duration: 500,
      easing: Easing.out(Easing.cubic),
    });
    setTimeout(() => {
      scale.value = withTiming(1, { duration: 500 });
    }, 500);
  };

  // Function to trigger rotation animation
  const handleRotationAnimation = () => {
    rotation.value = withTiming(360, {
      duration: 1000,
      easing: Easing.inOut(Easing.cubic),
    });
    setTimeout(() => {
      rotation.value = 0;
    }, 1000);
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.container, animatedStyle]}>
        <View style={styles.box} />
        <View style={styles.buttonContainer}>
          <View style={styles.button} onTouchEnd={handleScaleAnimation}>
            <Animated.Text style={styles.buttonText}>Scale</Animated.Text>
          </View>
          <View style={styles.button} onTouchEnd={handleRotationAnimation}>
            <Animated.Text style={styles.buttonText}>Rotate</Animated.Text>
          </View>
        </View>
        <Animated.Text style={styles.hint}>Drag the box to move it</Animated.Text>
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  box: {
    width: 100,
    height: 100,
    backgroundColor: '#CB0C9F',
    borderRadius: 12,
    marginBottom: 20,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  hint: {
    marginTop: 15,
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
});
