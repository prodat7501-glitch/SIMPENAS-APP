"use client";

import React, { useEffect, useRef, useState } from "react";

interface SafeChartContainerProps {
  height: number;
  className?: string;
  children: (width: number, height: number) => React.ReactNode;
}

/**
 * Mengukur lebar kontainer grafik secara stabil (debounced) tanpa memakai
 * ResponsiveContainer bawaan Recharts, sehingga aman dari React error #185
 * (Maximum update depth exceeded) saat sidebar diminimalkan/diperluas.
 */
export function SafeChartContainer({
  height,
  className = "w-full",
  children,
}: SafeChartContainerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const measure = () => {
      const nextWidth = Math.floor(el.getBoundingClientRect().width);
      if (nextWidth <= 0) return;
      setWidth((prev) => (Math.abs(prev - nextWidth) >= 2 ? nextWidth : prev));
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      const onResize = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(measure, 120);
      };
      window.addEventListener("resize", onResize);
      return () => {
        if (timer) clearTimeout(timer);
        window.removeEventListener("resize", onResize);
      };
    }

    const observer = new ResizeObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 120);
    });
    observer.observe(el);

    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ height, minWidth: 0, overflow: "hidden" }}
    >
      {width > 0 ? children(width, height) : null}
    </div>
  );
}
