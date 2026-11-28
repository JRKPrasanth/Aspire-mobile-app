import React from 'react';
import { GestureHandlerRootView, GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

interface ZoomableViewProps {
  children: React.ReactNode;
  maxScale?: number;
  style?: any;
}

// Smooth, gentle spring — not too fast, slight natural overshoot
const SPRING_BACK = { damping: 20, stiffness: 120, mass: 0.9, overshootClamping: false };

// 0.6 = need to spread fingers 1.67x more to get same zoom → feels slower and controlled
const ZOOM_SENSITIVITY = 0.6;

const ZoomableView: React.FC<ZoomableViewProps> = ({
  children,
  maxScale = 3,
  style,
}) => {
  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);

  // Pinch handles the zoom scaling while 2 fingers are active
  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      // ZOOM_SENSITIVITY slows down the zoom rate for a smoother feel
      const adjusted = 1 + (e.scale - 1) * ZOOM_SENSITIVITY;
      const next = startScale.value * adjusted;
      scale.value = Math.min(Math.max(next, 1), maxScale);
    });

  // Manual gesture lives for the FULL touch lifetime — even after Pinch ends
  // when first finger lifts. This catches when the LAST finger leaves.
  const fingerTracker = Gesture.Manual()
    .onTouchesUp((e) => {
      if (e.numberOfTouches === 0) {
        // All fingers lifted — spring back smoothly
        scale.value = withSpring(1, SPRING_BACK);
        startScale.value = 1;
      }
      // If numberOfTouches > 0, one finger still touching → stay frozen at current zoom
    })
    .onTouchesCancelled(() => {
      scale.value = withSpring(1, SPRING_BACK);
      startScale.value = 1;
    });

  // Run both simultaneously — pinch for zoom, fingerTracker for release detection
  const combined = Gesture.Simultaneous(pinch, fingerTracker);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <GestureHandlerRootView style={[{ width: '100%' }, style]}>
      <GestureDetector gesture={combined}>
        <Animated.View style={[{ width: '100%' }, animatedStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
};

export default ZoomableView;



