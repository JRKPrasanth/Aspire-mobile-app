import {useSafeAreaInsets} from 'react-native-safe-area-context';

/**
 * Edge-to-Edge Window Insets hook.
 *
 * Backed by react-native-safe-area-context which internally uses
 * WindowInsetsCompat on Android 11+ (API 30) — avoids the background-color
 * flicker bug present in older StatusBar APIs.
 *
 * Adapts automatically to:
 *   - Phones with notches, punch-holes, and status bars of any height
 *   - Tablets and foldables with non-standard status bar heights
 *   - Gesture-only navigation (bottom inset ≈ 0)
 *   - 3-button navigation bar (larger bottom inset)
 *
 * @example
 *   const { statusBarHeight, bottomBarHeight } = useAppInsets();
 *   // header:  { paddingTop: statusBarHeight + CONTENT_PADDING }
 *   // scroll:  { paddingBottom: bottomBarHeight }
 */
export const useAppInsets = () => {
  const insets = useSafeAreaInsets();
  return {
    /** Dynamic status-bar height — safe area for header content. */
    statusBarHeight: insets.top,
    /** Bottom safe area — gesture handle height, minimum 8 px. */
    bottomBarHeight: Math.max(insets.bottom, 8),
  };
};
