import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Canvas, Circle, Rect, Line, Group, Paint } from '@react-native-skia/core';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';

/**
 * SkiaExample Component
 * Demonstrates custom UI drawing and animations using react-native-skia
 * Creates custom shapes: circles, rectangles, lines with animations
 */
export const SkiaExample: React.FC = () => {
  // Shared values for animation
  const circleRadius = useSharedValue(30);
  const rectWidth = useSharedValue(80);

  // Animate circle radius
  React.useEffect(() => {
    circleRadius.value = withRepeat(
      withTiming(50, {
        duration: 1500,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );

    rectWidth.value = withRepeat(
      withTiming(120, {
        duration: 1500,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true
    );
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.canvasWrapper}>
        <Canvas
          style={{ width: 300, height: 300 }}
          onDraw={({ canvas }) => {
            // Draw background
            canvas.drawRect(
              { x: 0, y: 0, width: 300, height: 300 },
              new Paint({
                color: '#f5f5f5',
              })
            );

            // Draw grid lines
            const gridSpacing = 30;
            const gridPaint = new Paint({
              color: '#e0e0e0',
              strokeWidth: 1,
            });

            for (let i = 0; i < 10; i++) {
              canvas.drawLine(
                i * gridSpacing,
                0,
                i * gridSpacing,
                300,
                gridPaint
              );
              canvas.drawLine(
                0,
                i * gridSpacing,
                300,
                i * gridSpacing,
                gridPaint
              );
            }

            // Draw decorative shapes
            const centerX = 150;
            const centerY = 150;

            // Outer circle
            const circlePaint = new Paint({
              color: '#CB0C9F',
              maskFilter: { type: 'blur', sigma: 2 },
            });
            canvas.drawCircle(centerX, centerY, 60, circlePaint);

            // Inner circle
            const innerCirclePaint = new Paint({
              color: '#ffffff',
            });
            canvas.drawCircle(centerX, centerY, 40, innerCirclePaint);

            // Center accent
            const accentPaint = new Paint({
              color: '#CB0C9F',
            });
            canvas.drawCircle(centerX, centerY, 15, accentPaint);

            // Decorative rectangles
            const rectPaint = new Paint({
              color: '#FFB347',
              style: 'stroke',
              strokeWidth: 2,
            });
            canvas.drawRect(
              { x: centerX - 80, y: centerY - 80, width: 160, height: 160 },
              rectPaint
            );
          }}
        />
      </View>

      <View style={styles.infoContainer}>
        <View style={styles.infoRow}>
          <View style={styles.infoBadge}>
            <View style={styles.infoBadgeBox} />
            <View style={styles.infoText}>
              <View style={styles.infoLabel}>
                <View style={styles.labelText}>Custom Drawing</View>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.infoRow}>
          <View style={styles.infoBadge}>
            <View
              style={[
                styles.infoBadgeBox,
                { backgroundColor: '#FFB347' },
              ]}
            />
            <View style={styles.infoText}>
              <View style={styles.infoLabel}>
                <View style={styles.labelText}>Advanced Shapes</View>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 15,
  },
  canvasWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#fff',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  infoContainer: {
    width: '100%',
    paddingHorizontal: 20,
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
  },
  infoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoBadgeBox: {
    width: 12,
    height: 12,
    borderRadius: 2,
    backgroundColor: '#CB0C9F',
  },
  infoText: {
    flex: 1,
  },
  infoLabel: {
    paddingVertical: 4,
  },
  labelText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '500',
  },
});
