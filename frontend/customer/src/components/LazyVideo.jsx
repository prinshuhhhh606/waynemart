import React, { useEffect, useRef, useState } from 'react';

/**
 * Viewport-gated video element: keeps initial paint and LCP clear by deferring
 * video source attachment until the element scrolls near the viewport.
 */
export default function LazyVideo({
  sources = [],
  poster,
  className = '',
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  rootMargin = '250px',
  preload = 'metadata',
  ariaHidden = true,
  style,
}) {
  const hostRef = useRef(null);
  const videoRef = useRef(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
    if (conn?.saveData) return;

    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldLoad(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  useEffect(() => {
    if (!shouldLoad || !autoPlay || !videoRef.current) return;
    const p = videoRef.current.play?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }, [shouldLoad, autoPlay]);

  return (
    <video
      ref={(node) => {
        hostRef.current = node;
        videoRef.current = node;
      }}
      autoPlay={shouldLoad && autoPlay}
      loop={loop}
      muted={muted}
      playsInline={playsInline}
      preload={shouldLoad ? preload : 'none'}
      poster={poster}
      aria-hidden={ariaHidden}
      className={className}
      style={style}
    >
      {shouldLoad &&
        sources.map((srcItem) => (
          <source key={srcItem.src} src={srcItem.src} type={srcItem.type} />
        ))}
    </video>
  );
}
