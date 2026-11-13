import { Children, forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { FavoriteScrollHandle, FavoriteScrollProps } from "./FavoriteScrollView";

// A native overflow area avoids competing with the page's RN Web scroll responder.
export default forwardRef<FavoriteScrollHandle, FavoriteScrollProps>(function FavoriteScrollView({
  children, label, onWidthChange, onOffsetChange,
}, ref) {
  const scroll = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    scrollTo: x => scroll.current?.scrollTo({ left: x, behavior: "smooth" }),
  }), []);

  useEffect(() => {
    const element = scroll.current;
    if (!element) return;
    const observer = new ResizeObserver(() => onWidthChange(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [onWidthChange]);

  return (
    <div ref={scroll} role="region" aria-label={label}
      onScroll={event => onOffsetChange(event.currentTarget.scrollLeft)}
      style={{ overflowX: "auto", overflowY: "hidden", scrollSnapType: "x mandatory",
        overscrollBehaviorX: "contain", scrollbarWidth: "none", minWidth: 0, paddingBottom: 6 }}>
      <div style={{ display: "flex", gap: 12, width: "max-content" }}>
        {Children.map(children, child => (
          <div style={{ display: "flex", flexShrink: 0, scrollSnapAlign: "start" }}>{child}</div>
        ))}
      </div>
    </div>
  );
});
