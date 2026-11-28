import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolate,
  Extrapolate,
  useAnimatedReaction,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { Canvas, Circle, Paint, Group } from '@react-native-skia/core';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

/**
 * AdvancedAnimationExample Component
 * Combines Reanimated + Skia for complex interactions
 * Features: Progress ring with animated percentage, gesture control, Skia rendering
 */
interface AdvancedAnimationExampleProps {
  initialProgress?: number;
}

export const AdvancedAnimationExample: React.FC<AdvancedAnimationExampleProps> = ({
  initialProgress = 0,
}) => {
  // Progress value (0-100)
  const progress = useSharedValue(initialProgress);
  const pressCount = useSharedValue(0);
  const pulseScale = useSharedValue(1);
  const containerRotation = useSharedValue(0);

  // Animated progress ring
  useAnimatedReaction(
    () => progress.value,
    (value) => {
      if (value >= 100) {
        // Trigger pulse animation when complete
        pulseScale.value = withTiming(1.2, { duration: 300 });
        setTimeout(() => {
          pulseScale.value = withTiming(1, { duration: 300 });
        }, 300);
      }
    }
  );

  // Gesture for swiping to increase progress
  const gesture = Gesture.Pan()
    .onChange((event) => {
      const delta = event.translationX / 50; // Normalize for progress
      progress.value = Math.min(100, Math.max(0, initialProgress + delta));
    });

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: pulseScale.value },
    ],
  }));

  const animatedProgressStyle = useAnimatedStyle(() => {
    const rotation = interpolate(
      progress.value,
      [0, 100],
      [0, 360],
      Extrapolate.CLAMP
    );
    return {
      transform: [{ rotate: `${rotation}deg` }],
    };
  });

  const handleIncrement = () => {
    progress.value = withTiming(Math.min(100, progress.value + 20), {
      duration: 500,
      easing: Easing.out(Easing.cubic),
    });
    pressCount.value = pressCount.value + 1;
  };

  const getProgressColor = () => {
    const p = progress.value;
    if (p < 33) return '#FF6B6B';
    if (p < 66) return '#FFA86D';
    return '#4ECDC4';
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.container, animatedContainerStyle]}>
        {/* Skia Canvas for custom progress ring */}
        <View style={styles.canvasContainer}>
          <Canvas
            style={{ width: 200, height: 200 }}
            onDraw={({ canvas }) => {
              const centerX = 100;
              const centerY = 100;
              const radius = 80;

              // Background circle
              const bgPaint = new Paint({
                color: '#f0f0f0',
              });
              canvas.drawCircle(centerX, centerY, radius, bgPaint);

              // Progress circle (will be animated by Reanimated)
              const progressValue = progress.value;
              const progressPercent = (progressValue / 100) * 360;

              const paintColor =
                progressValue < 33
                  ? '#FF6B6B'
                  : progressValue < 66
                  ? '#FFA86D'
                  : '#4ECDC4';

              const progressPaint = new Paint({
                color: paintColor,
                style: 'stroke',
                strokeWidth: 8,
                strokeCap: 'round',
              });

              // Draw progress arc
              // Note: For actual arc drawing, you'd typically use Path
              // This is a simplified circle-based representation
              const arcRadius = 70;
              const accentPaint = new Paint({
                color: paintColor,
              });
              canvas.drawCircle(
                centerX,
                centerY,
                arcRadius * (progressValue / 100),
                accentPaint
              );

              // Center circle
              const centerCirclePaint = new Paint({
                color: '#ffffff',
              });
              canvas.drawCircle(centerX, centerY, 50, centerCirclePaint);

              // Percentage text (simplified - draw a background for text)
              const textBgPaint = new Paint({
                color: paintColor,
              });
              canvas.drawCircle(centerX, centerY, 35, textBgPaint);
            }}
          />

          {/* Animated Progress Percentage */}
          <Animated.Text style={[styles.progressText, animatedProgressStyle]}>
            {`${Math.round(progress.value)}%`}
          </Animated.Text>
        </View>

        {/* Control Buttons */}
        <View style={styles.controlsContainer}>
          <View style={styles.button} onTouchEnd={handleIncrement}>
            <Animated.Text style={styles.buttonText}>+20%</Animated.Text>
          </View>
          <View
            style={styles.button}
            onTouchEnd={() => {
              progress.value = withTiming(0, { duration: 500 });
              pressCount.value = 0;
            }}
          >
            <Animated.Text style={styles.buttonText}>Reset</Animated.Text>
          </View>
        </View>

        {/* Info Display */}
        <View style={styles.infoPanel}>
          <View style={styles.infoPair}>
            <Animated.Text style={styles.infoLabel}>Progress</Animated.Text>
            <Animated.Text style={styles.infoValue}>
              {`${Math.round(progress.value)}%`}
            </Animated.Text>
          </View>
          <View style={styles.infoPair}>
            <Animated.Text style={styles.infoLabel}>Taps</Animated.Text>
            <Animated.Text style={styles.infoValue}>
              {pressCount.value}
            </Animated.Text>
          </View>
        </View>

        <Animated.Text style={styles.hint}>
          Swipe left/right to adjust progress
        </Animated.Text>
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 20,
    borderRadius: 12,
    backgroundColor: '#f9f9f9',
    marginHorizontal: 15,
    paddingHorizontal: 15,
  },
  canvasContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: 200,
    height: 200,
  },
  progressText: {
    position: 'absolute',
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
  },
  controlsContainer: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    justifyContent: 'center',
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: '#CB0C9F',
    borderRadius: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  infoPanel: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 15,
    gap: 30,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  infoPair: {
    alignItems: 'center',
    minWidth: 60,
  },
  infoLabel: {
    fontSize: 12,
    color: '#999',
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#CB0C9F',
  },
  hint: {
    fontSize: 12,
    color: '#999',
    fontStyle: 'italic',
  },
});
