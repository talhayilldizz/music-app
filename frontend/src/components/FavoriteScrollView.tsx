import { forwardRef, useImperativeHandle, useRef, type ReactNode } from "react";
import { ScrollView, type ScrollViewInstance } from "react-native";

export interface FavoriteScrollHandle {
  scrollTo: (x: number) => void;
}

export interface FavoriteScrollProps {
  children: ReactNode;
  label: string;
  snapInterval: number;
  onWidthChange: (width: number) => void;
  onOffsetChange: (offset: number) => void;
}

export default forwardRef<FavoriteScrollHandle, FavoriteScrollProps>(function FavoriteScrollView({
  children, label, snapInterval, onWidthChange, onOffsetChange,
}, ref) {
  const scroll = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => ({
    scrollTo: x => scroll.current?.scrollTo({ x, animated: true }),
  }), []);

  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
      accessibilityLabel={label} nestedScrollEnabled directionalLockEnabled
      decelerationRate="fast" snapToInterval={snapInterval} snapToAlignment="start"
      onLayout={event => onWidthChange(event.nativeEvent.layout.width)}
      onScroll={event => onOffsetChange(event.nativeEvent.contentOffset.x)} scrollEventThrottle={32}
      contentContainerStyle={{ gap: 12, paddingBottom: 6 }}>
      {children}
    </ScrollView>
  );
});
