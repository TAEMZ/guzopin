"use client";

interface BackdropPalette {
  bg: string;
  bgInner: string;
  ring: string;
  shirt: string;
  beanie: string;
}

const BACKDROP_PALETTES: BackdropPalette[] = [
  {
    bg: "#DBEAFE",
    bgInner: "#EFF6FF",
    ring: "rgba(29, 78, 216, 0.22)",
    shirt: "#1D4ED8",
    beanie: "#1E40AF",
  },
  {
    bg: "#DCFCE7",
    bgInner: "#F0FDF4",
    ring: "rgba(21, 128, 61, 0.22)",
    shirt: "#15803D",
    beanie: "#166534",
  },
  {
    bg: "#E0F2FE",
    bgInner: "#F0F9FF",
    ring: "rgba(2, 132, 199, 0.22)",
    shirt: "#0369A1",
    beanie: "#075985",
  },
  {
    bg: "#FEF3C7",
    bgInner: "#FFFBEB",
    ring: "rgba(217, 119, 6, 0.24)",
    shirt: "#B45309",
    beanie: "#92400E",
  },
  {
    bg: "#EDE9FE",
    bgInner: "#F5F3FF",
    ring: "rgba(91, 75, 138, 0.22)",
    shirt: "#5B4B8A",
    beanie: "#4C1D95",
  },
  {
    bg: "#CCFBF1",
    bgInner: "#F0FDFA",
    ring: "rgba(15, 118, 110, 0.22)",
    shirt: "#0F766E",
    beanie: "#115E59",
  },
  {
    bg: "#FCE7F3",
    bgInner: "#FDF2F8",
    ring: "rgba(190, 24, 93, 0.2)",
    shirt: "#BE185D",
    beanie: "#9D174D",
  },
  {
    bg: "#E2E8F0",
    bgInner: "#F8FAFC",
    ring: "rgba(51, 65, 85, 0.22)",
    shirt: "#334155",
    beanie: "#1E293B",
  },
];

interface SkinTone {
  base: string;
  shade: string;
  cheek: string;
}

const SKIN_TONES: SkinTone[] = [
  { base: "#F6D2B8", shade: "#E3B494", cheek: "#F29C8B" },
  { base: "#E4B28B", shade: "#CC966D", cheek: "#E28A72" },
  { base: "#C98A5B", shade: "#AD7043", cheek: "#C96E56" },
  { base: "#A56942", shade: "#8A5330", cheek: "#B15A48" },
  { base: "#7D482A", shade: "#64371E", cheek: "#91453B" },
  { base: "#57301B", shade: "#422212", cheek: "#6F322B" },
];

const HAIR_COLORS = ["#14191F", "#2B1B14", "#4A2C1D", "#6E3520", "#334155"];

function hashUsername(username: string): number {
  let h = 2166136261;
  const clean = username.trim().toLowerCase() || "guzo";
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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
  const palette = BACKDROP_PALETTES[hash % BACKDROP_PALETTES.length];
  const skin = SKIN_TONES[(hash >>> 3) % SKIN_TONES.length];
  const hairStyle = (hash >>> 6) % 6; // 0: afro, 1: crop, 2: bob, 3: beanie, 4: puff, 5: wavy
  const hairColor = HAIR_COLORS[(hash >>> 9) % HAIR_COLORS.length];
  const smileStyle = (hash >>> 12) % 4;
  const glassesStyle = (hash >>> 15) % 7; // 0: round, 1: square, 2..6: none
  const blinkDelay = `-${((hash >>> 18) % 48) * 0.11}s`;

  const cleanLabel = username.trim() || "commuter";

  return (
    <span
      role="img"
      aria-label={`@${cleanLabel} avatar`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${palette.bgInner} 0%, ${palette.bg} 78%)`,
        boxShadow: `inset 0 1px 2px rgba(255, 255, 255, 0.85), 0 0 0 1.5px ${palette.ring}`,
      }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full select-none ${className}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="h-full w-full"
        aria-hidden="true"
      >
        {/* Back hair layer for bob / wavy / puff / afro */}
        {hairStyle === 0 && (
          <circle cx="20" cy="17.5" r="12.5" fill={hairColor} />
        )}
        {hairStyle === 2 && (
          <path
            d="M8.5 21 C8.5 10.5 31.5 10.5 31.5 21 L32.2 31.5 C28 33 25 32 25 28 L15 28 C15 32 12 33 7.8 31.5 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 4 && (
          <>
            <circle cx="20" cy="7.5" r="5.5" fill={hairColor} />
            <circle cx="20" cy="16.5" r="10.2" fill={hairColor} />
          </>
        )}
        {hairStyle === 5 && (
          <path
            d="M9 19 C8.5 9.5 31.5 9.5 31 19 C32.5 23 31.5 27.5 29 29.5 L11 29.5 C8.5 27.5 7.5 23 9 19 Z"
            fill={hairColor}
          />
        )}

        {/* Shoulders / transit jacket */}
        <path
          d="M6.5 40 C7.5 31.8 13.2 29.5 20 29.5 C26.8 29.5 32.5 31.8 33.5 40 Z"
          fill={palette.shirt}
        />
        {/* Subtle collar highlight */}
        <path
          d="M15.6 30.1 L20 34.2 L24.4 30.1"
          fill="none"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Neck */}
        <rect
          x="17"
          y="25.5"
          width="6"
          height="5.5"
          rx="2.6"
          fill={skin.shade}
        />

        {/* Ears */}
        <circle cx="10.6" cy="20.2" r="2.2" fill={skin.shade} />
        <circle cx="29.4" cy="20.2" r="2.2" fill={skin.shade} />

        {/* Face */}
        <rect
          x="11"
          y="10.8"
          width="18"
          height="17.2"
          rx="8.6"
          fill={skin.base}
        />

        {/* Soft cheeks */}
        <ellipse
          cx="14.2"
          cy="22.1"
          rx="2"
          ry="1.15"
          fill={skin.cheek}
          fillOpacity="0.32"
        />
        <ellipse
          cx="25.8"
          cy="22.1"
          rx="2"
          ry="1.15"
          fill={skin.cheek}
          fillOpacity="0.32"
        />

        {/* Brows */}
        <path
          d="M13.6 16.5 Q15.5 15.6 17.3 16.4"
          fill="none"
          stroke={hairColor}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M22.7 16.4 Q24.5 15.6 26.4 16.5"
          fill="none"
          stroke={hairColor}
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {/* Animated blinking eyes */}
        <g className="gp-avatar-eyes" style={{ animationDelay: blinkDelay }}>
          <ellipse cx="15.5" cy="19.1" rx="1.45" ry="1.6" fill="#14191F" />
          <ellipse cx="24.5" cy="19.1" rx="1.45" ry="1.6" fill="#14191F" />
          <circle cx="16.0" cy="18.55" r="0.48" fill="#FFFFFF" />
          <circle cx="25.0" cy="18.55" r="0.48" fill="#FFFFFF" />
        </g>

        {/* Nose */}
        <path
          d="M19.8 19.6 Q20.5 21.1 19.4 21.5"
          fill="none"
          stroke={skin.shade}
          strokeWidth="1.1"
          strokeLinecap="round"
        />

        {/* Mouth / Smile */}
        {smileStyle === 0 && (
          <path
            d="M16.4 23.6 Q20 26.3 23.6 23.6 Z"
            fill="#FFFFFF"
            stroke="#5A2A27"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        )}
        {smileStyle === 1 && (
          <path
            d="M16.6 23.8 Q20 26.2 23.4 23.8"
            fill="none"
            stroke="#4A231E"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        )}
        {smileStyle === 2 && (
          <path
            d="M17.2 24.1 Q20.4 25.5 23.2 23.5"
            fill="none"
            stroke="#4A231E"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        )}
        {smileStyle === 3 && (
          <>
            <path
              d="M16.6 23.4 Q20 26.8 23.4 23.4 Z"
              fill="#7F1D1D"
            />
            <path d="M17.4 23.7 Q20 24.6 22.6 23.7 Z" fill="#FFFFFF" />
          </>
        )}

        {/* Optional Glasses */}
        {glassesStyle === 0 && (
          <g stroke="#14191F" strokeWidth="1.05" fill="rgba(255,255,255,0.16)">
            <circle cx="15.5" cy="19.1" r="2.75" />
            <circle cx="24.5" cy="19.1" r="2.75" />
            <line x1="18.25" y1="19.1" x2="21.75" y2="19.1" />
          </g>
        )}
        {glassesStyle === 1 && (
          <g stroke="#334155" strokeWidth="1.05" fill="rgba(255,255,255,0.16)">
            <rect x="12.6" y="16.8" width="5.8" height="4.4" rx="1.2" />
            <rect x="21.6" y="16.8" width="5.8" height="4.4" rx="1.2" />
            <line x1="18.4" y1="18.8" x2="21.6" y2="18.8" />
          </g>
        )}

        {/* Front Hair / Headwear */}
        {hairStyle === 0 && (
          <path
            d="M10.8 16 C11.5 11.2 15.5 9.8 20 9.8 C24.5 9.8 28.5 11.2 29.2 16 C27 13.6 23.8 13.4 20 13.8 C16.2 13.4 13 13.6 10.8 16 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 1 && (
          <path
            d="M10.8 16.5 C10.8 10.2 14.8 8.6 20 8.6 C25.2 8.6 29.2 10.2 29.2 16.5 C27.4 13.3 24 12.6 20 12.6 C16 12.6 12.6 13.3 10.8 16.5 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 2 && (
          <path
            d="M10.8 16.2 C11.4 10.2 16.2 9.2 20.5 9.4 C25.2 9.6 28.8 11.5 29.2 16.2 C26.6 13.2 22.8 12.2 18.8 13.6 C15.2 14.8 12.8 14.6 10.8 16.2 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 3 && (
          <>
            <path
              d="M10.4 14.8 C10.8 7.6 15.2 5.6 20 5.6 C24.8 5.6 29.2 7.6 29.6 14.8 Z"
              fill={palette.beanie}
            />
            <rect
              x="9.8"
              y="12.5"
              width="20.4"
              height="3.4"
              rx="1.7"
              fill={palette.shirt}
            />
          </>
        )}
        {hairStyle === 4 && (
          <path
            d="M11 15.8 C12.4 11.5 16 10.5 20 10.5 C24 10.5 27.6 11.5 29 15.8 C26.4 13.4 23.4 12.8 20 12.8 C16.6 12.8 13.6 13.4 11 15.8 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 5 && (
          <path
            d="M10.6 16.4 C11.2 10.2 15.4 9 20.2 9 C25 9 28.8 10.6 29.4 16.4 C26.2 13.8 23.4 12.4 19.6 13.2 C15.8 14 13 14.4 10.6 16.4 Z"
            fill={hairColor}
          />
        )}
      </svg>
    </span>
  );
}
