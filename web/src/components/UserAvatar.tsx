"use client";

interface AvatarStyle {
  bg: string;
  accent: string;
  ring: string;
}

const AVATAR_STYLES: AvatarStyle[] = [
  { bg: "#1B4965", accent: "#62B6CB", ring: "rgba(98, 182, 203, 0.35)" },
  { bg: "#1F6F50", accent: "#84D2A7", ring: "rgba(132, 210, 167, 0.35)" },
  { bg: "#5B4B8A", accent: "#B8A9E8", ring: "rgba(184, 169, 232, 0.35)" },
  { bg: "#B45309", accent: "#FCD34D", ring: "rgba(252, 211, 77, 0.35)" },
  { bg: "#0F766E", accent: "#5EEAD4", ring: "rgba(94, 234, 212, 0.35)" },
  { bg: "#334155", accent: "#94A3B8", ring: "rgba(148, 163, 184, 0.35)" },
  { bg: "#7C2D12", accent: "#FDBA74", ring: "rgba(253, 186, 116, 0.35)" },
  { bg: "#1E3A5F", accent: "#93C5FD", ring: "rgba(147, 197, 253, 0.35)" },
];

function hashUsername(username: string): number {
  let h = 0;
  const clean = username.trim().toLowerCase() || "guzo";
  for (let i = 0; i < clean.length; i++) {
    h = (h * 31 + clean.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function UserAvatar({
  username,
  size = 36,
  className = "",
}: {
  username: string;
  size?: number;
  className?: string;
}) {
  const hash = hashUsername(username);
  const style = AVATAR_STYLES[hash % AVATAR_STYLES.length];
  const initial = (username.trim().charAt(0) || "G").toUpperCase();
  const variant = hash % 3;

  return (
    <span
      style={{
        width: size,
        height: size,
        backgroundColor: style.bg,
        boxShadow: `0 0 0 1.5px ${style.ring}`,
      }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none ${className}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {variant === 0 && (
          <>
            <circle cx="31" cy="9" r="9" fill={style.accent} fillOpacity="0.28" />
            <circle cx="10" cy="34" r="11" fill={style.accent} fillOpacity="0.2" />
          </>
        )}
        {variant === 1 && (
          <>
            <path
              d="M0 30 Q20 20 40 30 L40 40 L0 40 Z"
              fill={style.accent}
              fillOpacity="0.26"
            />
            <circle cx="29" cy="11" r="4.5" fill={style.accent} fillOpacity="0.4" />
          </>
        )}
        {variant === 2 && (
          <>
            <circle cx="20" cy="14" r="6" fill={style.accent} fillOpacity="0.32" />
            <path
              d="M8 38 C8 28 32 28 32 38 Z"
              fill={style.accent}
              fillOpacity="0.28"
            />
          </>
        )}
      </svg>
      <span
        style={{ fontSize: Math.max(11, Math.round(size * 0.42)) }}
        className="relative z-10 font-bold leading-none text-white drop-shadow-sm"
      >
        {initial}
      </span>
    </span>
  );
}
