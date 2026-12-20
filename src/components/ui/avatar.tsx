"use client";

import { useState } from "react";

function initialsOf(name: string): string {
  const parts = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return parts || "?";
}

export function Avatar({
  name,
  src,
  size = 32,
  className = "",
}: {
  name: string;
  src?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const base = "shrink-0 rounded-full object-cover shadow-sm";
  const style = { width: size, height: size };

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        style={{ ...style, fontSize: Math.max(10, Math.round(size * 0.36)) }}
        className={`grid place-items-center bg-slate-900 font-semibold text-white ${base} ${className}`}
      >
        {initialsOf(name)}
      </span>
    );
  }

  return (
    // Gravatar is an external image host, so a plain img with a safe fallback is
    // intentional (no next/image remotePatterns configuration required).
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={style}
      className={`${base} bg-slate-100 ${className}`}
    />
  );
}
