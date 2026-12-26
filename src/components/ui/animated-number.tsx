"use client";

import { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  duration?: number;
  delay?: number;
  prefix?: string;
  suffix?: string;
  formatter?: (val: number) => string;
  className?: string;
}

export function AnimatedNumber({
  value,
  duration = 950,
  delay = 0,
  prefix = "",
  suffix = "",
  formatter,
  className,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      prevRef.current = value;
      const frame = window.requestAnimationFrame(() => setDisplayValue(value));
      return () => window.cancelAnimationFrame(frame);
    }

    const startValue = prevRef.current;
    const delta = value - startValue;
    if (delta === 0) return;

    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const run = () => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 4);
        setDisplayValue(Math.round(startValue + delta * eased));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          prevRef.current = value;
        }
      };
      rafId = window.requestAnimationFrame(tick);
    };

    if (delay > 0) {
      timerId = setTimeout(run, delay);
    } else {
      run();
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, duration, delay]);

  const rendered = formatter ? formatter(displayValue) : displayValue.toLocaleString("en-IN");

  return (
    <span className={className}>
      {prefix}
      {rendered}
      {suffix}
    </span>
  );
}
