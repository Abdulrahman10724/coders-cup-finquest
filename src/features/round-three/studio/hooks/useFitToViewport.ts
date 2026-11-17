import { useCallback, useEffect, useRef } from 'react';

/**
 * Sizes a full-screen studio panel to exactly the space left under the Round 3
 * navigation bar, so the page itself never scrolls (`h-screen` alone is one
 * nav-bar taller than the window). Returns a callback ref, so it also works when
 * a screen swaps its root element (loading -> conversation -> receipt).
 */
export function useFitToViewport<T extends HTMLElement>() {
  const elementRef = useRef<T | null>(null);

  const fit = useCallback(() => {
    const element = elementRef.current;
    if (!element || typeof window === 'undefined') return;
    const top = Math.max(0, element.getBoundingClientRect().top + window.scrollY);
    element.style.height = `${Math.max(320, window.innerHeight - top)}px`;
  }, []);

  useEffect(() => {
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
    };
  }, [fit]);

  return useCallback(
    (element: T | null) => {
      elementRef.current = element;
      if (element) {
        window.scrollTo({ top: 0 });
        fit();
      }
    },
    [fit],
  );
}
