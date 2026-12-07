"use client";

import { avatarGalleryItem, type AvatarPalette } from "@/lib/avatar-gallery";
import { cn } from "@/lib/utils";

function Glyph({ glyph, palette }: { glyph: string; palette: AvatarPalette }) {
  const ink = palette.ink;
  const accent = palette.accent;
  const line = {
    fill: "none",
    stroke: ink,
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const soft = { fill: accent, opacity: 0.36 };

  switch (glyph) {
    case "fox":
      return (
        <g>
          <path d="M17 24l-3-13 13 6zM47 24l3-13-13 6z" fill={accent} />
          <circle cx="32" cy="37" r="17" {...soft} stroke={ink} strokeWidth="2.2" />
          <circle cx="26" cy="35" r="2.3" fill={ink} />
          <circle cx="38" cy="35" r="2.3" fill={ink} />
          <path d="M32 41l-3 3h6z" fill={ink} />
          <path d="M28 48c2 2 6 2 8 0" {...line} />
        </g>
      );
    case "bear":
    case "koala":
      return (
        <g>
          <circle cx="18" cy="24" r="7" fill={accent} opacity="0.55" />
          <circle cx="46" cy="24" r="7" fill={accent} opacity="0.55" />
          <circle cx="32" cy="38" r="18" {...soft} stroke={ink} strokeWidth="2.2" />
          <circle cx="26" cy="35" r="2.2" fill={ink} />
          <circle cx="38" cy="35" r="2.2" fill={ink} />
          <ellipse cx="32" cy="43" rx="5" ry="4" fill={ink} opacity="0.8" />
          <path d="M32 47v3M27 50c2 2 8 2 10 0" {...line} />
        </g>
      );
    case "cat":
      return (
        <g>
          <path d="M16 25l1-11 9 5zM48 25l-1-11-9 5z" fill={accent} opacity="0.7" />
          <circle cx="32" cy="37" r="16" {...soft} stroke={ink} strokeWidth="2.2" />
          <path d="M24 35h4M36 35h4" {...line} />
          <path d="M32 41l-3 3h6z" fill={ink} />
          <path d="M15 41h7M42 41h7M18 46h6M40 46h6" {...line} opacity="0.6" />
        </g>
      );
    case "owl":
      return (
        <g>
          <path d="M17 23l5-6 3 8zM47 23l-5-6-3 8z" fill={accent} opacity="0.7" />
          <ellipse cx="32" cy="37" rx="17" ry="18" {...soft} stroke={ink} strokeWidth="2.2" />
          <circle cx="25" cy="33" r="5.5" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="39" cy="33" r="5.5" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="25" cy="33" r="2" fill={ink} />
          <circle cx="39" cy="33" r="2" fill={ink} />
          <path d="M32 38l-3 4h6z" fill={ink} />
        </g>
      );
    case "frog":
      return (
        <g>
          <circle cx="22" cy="25" r="7" fill={accent} opacity="0.7" />
          <circle cx="42" cy="25" r="7" fill={accent} opacity="0.7" />
          <ellipse cx="32" cy="39" rx="18" ry="14" {...soft} stroke={ink} strokeWidth="2.2" />
          <circle cx="27" cy="27" r="2.4" fill={ink} />
          <circle cx="37" cy="27" r="2.4" fill={ink} />
          <path d="M24 43c5 5 11 5 16 0" {...line} />
        </g>
      );
    case "panda":
      return (
        <g>
          <circle cx="19" cy="25" r="6" fill={ink} opacity="0.75" />
          <circle cx="45" cy="25" r="6" fill={ink} opacity="0.75" />
          <circle
            cx="32"
            cy="38"
            r="18"
            fill="white"
            fillOpacity="0.7"
            stroke={ink}
            strokeWidth="2"
          />
          <ellipse cx="26" cy="35" rx="4" ry="5" fill={ink} transform="rotate(-18 26 35)" />
          <ellipse cx="38" cy="35" rx="4" ry="5" fill={ink} transform="rotate(18 38 35)" />
          <ellipse cx="32" cy="44" rx="3" ry="2" fill={ink} />
        </g>
      );
    case "bunny":
      return (
        <g>
          <ellipse cx="24" cy="20" rx="4.5" ry="12" fill={accent} opacity="0.6" />
          <ellipse cx="40" cy="20" rx="4.5" ry="12" fill={accent} opacity="0.6" />
          <circle cx="32" cy="39" r="16" {...soft} stroke={ink} strokeWidth="2.2" />
          <circle cx="26" cy="37" r="2.1" fill={ink} />
          <circle cx="38" cy="37" r="2.1" fill={ink} />
          <path d="M32 42l-2 2h4z" fill={ink} />
          <path d="M29 47c2 1.5 4 1.5 6 0" {...line} />
        </g>
      );
    case "penguin":
    case "whale":
      return (
        <g>
          <ellipse
            cx="32"
            cy="38"
            rx="17"
            ry="18"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2.2"
          />
          <ellipse cx="32" cy="45" rx="11" ry="9" fill="white" fillOpacity="0.75" />
          <circle cx="26" cy="33" r="2.2" fill={ink} />
          <circle cx="38" cy="33" r="2.2" fill={ink} />
          <path d="M32 38l-3 4h6z" fill={ink} />
          {glyph === "whale" && <path d="M46 34c5-4 8-2 8 2-4 1-6 1-8-2z" fill={accent} />}
          <path d="M12 43c-4-1-6 2-5 5 3 0 5-1 6-3" fill={accent} />
        </g>
      );
    case "tiger":
      return (
        <g>
          <path d="M16 25l1-11 9 5zM48 25l-1-11-9 5z" fill={accent} opacity="0.7" />
          <circle
            cx="32"
            cy="37"
            r="17"
            fill={accent}
            opacity="0.5"
            stroke={ink}
            strokeWidth="2.2"
          />
          <path d="M24 25l2 4M40 25l-2 4M20 32l5 2M44 32l-5 2" {...line} opacity="0.75" />
          <circle cx="26" cy="36" r="2.2" fill={ink} />
          <circle cx="38" cy="36" r="2.2" fill={ink} />
          <path d="M32 42l-3 3h6z" fill={ink} />
          <path d="M27 48c3 2 7 2 10 0" {...line} />
        </g>
      );

    case "person":
    case "person2":
    case "person3":
    case "person4":
    case "person5": {
      const hair =
        glyph === "person"
          ? "M17 29c0-11 7-17 15-17s15 6 15 17c-3-6-8-9-15-9s-12 3-15 9z"
          : glyph === "person2"
            ? "M18 32c-2-13 5-20 14-20s16 7 14 20c-2-6-5-10-8-12l-6 6-6-6c-3 2-6 6-8 12z"
            : glyph === "person3"
              ? "M17 30c0-12 7-18 15-18s15 6 15 18c-4-4-9-6-15-6s-11 2-15 6z"
              : glyph === "person4"
                ? "M18 28c1-10 6-15 14-15s13 5 14 15c-2-3-5-5-8-5H26c-3 0-6 2-8 5z"
                : "M17 31c0-13 7-19 15-19s15 6 15 19c-2-4-4-6-6-7l-9 7-9-7c-2 1-4 3-6 7z";
      return (
        <g>
          <circle cx="32" cy="41" r="19" fill="white" fillOpacity="0.35" />
          <path d="M13 58c2-9 9-14 19-14s17 5 19 14z" fill={accent} opacity="0.78" />
          <circle
            cx="32"
            cy="31"
            r="12"
            fill={accent}
            opacity="0.35"
            stroke={ink}
            strokeWidth="1.6"
          />
          <path d={hair} fill={ink} opacity="0.85" />
          <circle cx="28" cy="32" r="1.6" fill={ink} />
          <circle cx="36" cy="32" r="1.6" fill={ink} />
          <path d="M29 38c2 1.5 4 1.5 6 0" {...line} strokeWidth="1.9" />
        </g>
      );
    }

    case "dragon":
      return (
        <g>
          <path d="M18 23l2-11 7 7zM46 23l-2-11-7 7z" fill={accent} />
          <ellipse
            cx="32"
            cy="38"
            rx="17"
            ry="16"
            fill={accent}
            opacity="0.5"
            stroke={ink}
            strokeWidth="2.2"
          />
          <path d="M22 32l6 3-6 3M42 32l-6 3 6 3" {...line} />
          <path d="M28 47c3 3 5 3 8 0" {...line} />
          <circle cx="32" cy="40" r="1.7" fill={ink} />
        </g>
      );
    case "robot":
      return (
        <g>
          <path d="M32 12v6" {...line} />
          <circle cx="32" cy="11" r="3" fill={accent} />
          <rect
            x="15"
            y="20"
            width="34"
            height="32"
            rx="10"
            fill={accent}
            opacity="0.35"
            stroke={ink}
            strokeWidth="2.2"
          />
          <rect x="21" y="28" width="8" height="7" rx="2.5" fill={ink} />
          <rect x="35" y="28" width="8" height="7" rx="2.5" fill={ink} />
          <path d="M25 44h14" {...line} />
          <path d="M12 30v10M52 30v10" {...line} />
        </g>
      );
    case "ghost":
      return (
        <g>
          <path
            d="M17 50V32c0-9 6-16 15-16s15 7 15 16v18l-5-4-5 4-5-4-5 4-5-4z"
            fill="white"
            fillOpacity="0.66"
            stroke={ink}
            strokeWidth="2.2"
          />
          <circle cx="26" cy="33" r="2.3" fill={ink} />
          <circle cx="38" cy="33" r="2.3" fill={ink} />
          <path d="M28 41c2 2 6 2 8 0" {...line} />
        </g>
      );
    case "alien":
      return (
        <g>
          <path d="M32 15v-6M20 19l-4-5M44 19l4-5" {...line} />
          <circle cx="32" cy="13" r="2.5" fill={accent} />
          <ellipse
            cx="32"
            cy="37"
            rx="16"
            ry="19"
            fill={accent}
            opacity="0.4"
            stroke={ink}
            strokeWidth="2.2"
          />
          <ellipse cx="25" cy="35" rx="4.5" ry="7" fill={ink} transform="rotate(-20 25 35)" />
          <ellipse cx="39" cy="35" rx="4.5" ry="7" fill={ink} transform="rotate(20 39 35)" />
          <path d="M28 48c2 1.5 6 1.5 8 0" {...line} />
        </g>
      );
    case "wizard":
      return (
        <g>
          <path
            d="M16 28l16-20 16 20z"
            fill={accent}
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="23" r="1.7" fill="white" />
          <circle cx="36" cy="20" r="1.4" fill="white" />
          <circle
            cx="32"
            cy="40"
            r="12"
            fill={accent}
            opacity="0.35"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M27 38h2M35 38h2M29 45c2 1.5 4 1.5 6 0" {...line} />
          <path d="M19 54c3-6 8-9 13-9s10 3 13 9" {...line} />
        </g>
      );
    case "unicorn":
      return (
        <g>
          <path d="M32 11l5 12H27z" fill={accent} stroke={ink} strokeWidth="1.8" />
          <ellipse
            cx="32"
            cy="40"
            rx="17"
            ry="15"
            fill={accent}
            opacity="0.35"
            stroke={ink}
            strokeWidth="2.2"
          />
          <path d="M18 25l2-11 7 8z" fill={accent} opacity="0.65" />
          <circle cx="26" cy="37" r="2" fill={ink} />
          <circle cx="38" cy="37" r="2" fill={ink} />
          <path d="M29 45c2 1.5 4 1.5 6 0" {...line} />
          <path d="M22 29c4-3 8-3 10 0M32 29c4-3 8-3 10 0" {...line} opacity="0.5" />
        </g>
      );
    case "mermaid":
      return (
        <g>
          <circle
            cx="32"
            cy="29"
            r="10"
            fill={accent}
            opacity="0.35"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path
            d="M20 27c2-9 8-13 12-13s10 4 12 13c-4-4-8-5-12-5s-8 1-12 5z"
            fill={accent}
            opacity="0.7"
          />
          <circle cx="28" cy="29" r="1.6" fill={ink} />
          <circle cx="36" cy="29" r="1.6" fill={ink} />
          <path
            d="M23 40c6 3 12 3 18 0-1 8-5 12-9 15-4-3-8-7-9-15z"
            fill={accent}
            opacity="0.5"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M32 53c-4 3-4 7 0 8 4-1 4-5 0-8z" fill={accent} />
        </g>
      );
    case "knight":
      return (
        <g>
          <path
            d="M18 26c0-8 6-13 14-13s14 5 14 13v10c0 9-6 15-14 18-8-3-14-9-14-18z"
            fill={accent}
            opacity="0.4"
            stroke={ink}
            strokeWidth="2.2"
          />
          <path d="M23 30h18M23 37h18" {...line} opacity="0.75" />
          <path d="M32 22v36" {...line} opacity="0.5" />
          <path d="M28 48h8" {...line} />
        </g>
      );
    case "phoenix":
      return (
        <g>
          <path d="M32 14c6 6 6 12 0 18-6-6-6-12 0-18z" fill={accent} />
          <path
            d="M18 24c-1 10 4 17 14 22 10-5 15-12 14-22-4 6-8 9-14 9s-10-3-14-9z"
            fill={accent}
            opacity="0.6"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M13 41c4 0 7 2 9 5M51 41c-4 0-7 2-9 5" {...line} />
          <circle cx="29" cy="29" r="1.6" fill={ink} />
          <circle cx="35" cy="29" r="1.6" fill={ink} />
        </g>
      );
    case "genie":
      return (
        <g>
          <path
            d="M26 22h12l-1 22H27z"
            fill={accent}
            opacity="0.6"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M20 54c-6 0-9-5-6-10 2 4 5 5 9 4" {...line} />
          <path d="M44 54c6 0 9-5 6-10-2 4-5 5-9 4" {...line} />
          <circle cx="32" cy="18" r="5" fill={accent} stroke={ink} strokeWidth="1.8" />
          <circle cx="28" cy="30" r="1.6" fill={ink} />
          <circle cx="36" cy="30" r="1.6" fill={ink} />
        </g>
      );

    case "sun":
      return (
        <g>
          <circle cx="32" cy="32" r="12" fill={accent} />
          <g {...line}>
            <path d="M32 12v6M32 46v6M12 32h6M46 32h6M18 18l4 4M42 42l4 4M46 18l-4 4M22 42l-4 4" />
          </g>
        </g>
      );
    case "moon":
      return (
        <g>
          <path
            d="M41 13c-10 2-17 10-17 20s8 18 18 19c-13 4-26-4-26-19 0-13 11-23 25-20z"
            fill={accent}
            opacity="0.8"
            stroke={ink}
            strokeWidth="1.8"
          />
          <circle cx="45" cy="18" r="1.5" fill={ink} />
          <circle cx="51" cy="30" r="1" fill={ink} />
        </g>
      );
    case "tree":
      return (
        <g>
          <rect x="29" y="38" width="6" height="17" rx="2" fill={ink} opacity="0.65" />
          <circle cx="24" cy="29" r="11" fill={accent} opacity="0.6" />
          <circle cx="40" cy="29" r="11" fill={accent} opacity="0.75" />
          <circle cx="32" cy="21" r="11" fill={accent} opacity="0.5" />
        </g>
      );
    case "leaf":
      return (
        <g>
          <path
            d="M18 46C18 26 32 14 50 14c0 18-12 32-32 32z"
            fill={accent}
            opacity="0.7"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M20 44c8-10 16-18 26-26M30 34l-1 8M37 28l7 1" {...line} opacity="0.75" />
        </g>
      );
    case "mountain":
      return (
        <g>
          <path
            d="M9 50l16-28 10 16 7-10 13 22z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M22 28l3 5 3-4" {...line} />
          <circle cx="47" cy="20" r="4" fill={accent} />
        </g>
      );
    case "wave":
      return (
        <g>
          <path
            d="M10 38c7-9 13-9 20 0s13 9 20 0M10 48c7-9 13-9 20 0s13 9 20 0"
            {...line}
            stroke={accent}
            strokeWidth="3.4"
          />
          <path d="M18 22c5-5 10-5 15 0s10 5 15 0" {...line} opacity="0.65" />
        </g>
      );
    case "flower":
      return (
        <g>
          {[0, 60, 120, 180, 240, 300].map((angle) => (
            <ellipse
              key={angle}
              cx="32"
              cy="20"
              rx="5.5"
              ry="9"
              fill={accent}
              opacity="0.7"
              transform={`rotate(${angle} 32 32)`}
            />
          ))}
          <circle cx="32" cy="32" r="6" fill={ink} opacity="0.8" />
        </g>
      );
    case "cloud":
      return (
        <g>
          <path
            d="M18 44c-6 0-9-5-6-10 2-4 6-5 9-4 1-8 7-13 15-13 9 0 15 6 16 14 4 0 7 3 7 6 0 4-3 7-8 7z"
            fill={accent}
            opacity="0.6"
            stroke={ink}
            strokeWidth="2"
          />
        </g>
      );
    case "rainbow":
      return (
        <g fill="none" strokeWidth="4" strokeLinecap="round">
          <path d="M13 45c0-14 8-24 19-24s19 10 19 24" stroke={accent} />
          <path d="M20 45c0-10 5-17 12-17s12 7 12 17" stroke={ink} opacity="0.6" />
          <path d="M27 45c0-6 2-10 5-10s5 4 5 10" stroke={accent} opacity="0.55" />
        </g>
      );
    case "cactus":
      return (
        <g>
          <rect
            x="27"
            y="18"
            width="10"
            height="34"
            rx="5"
            fill={accent}
            opacity="0.75"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M27 34h-6c-4 0-5-3-5-7s3-6 5-4v7M37 29h5c3 0 4-2 4-5s-2-5-4-4v6" {...line} />
          <path d="M20 52h24" {...line} />
        </g>
      );

    case "pizza":
      return (
        <g>
          <path
            d="M32 12L52 51c-13 5-27 5-40 0z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="30" r="2.5" fill={ink} opacity="0.7" />
          <circle cx="38" cy="40" r="2.5" fill={ink} opacity="0.7" />
          <circle cx="31" cy="45" r="2.2" fill={ink} opacity="0.7" />
        </g>
      );
    case "sushi":
      return (
        <g>
          <ellipse cx="32" cy="44" rx="21" ry="8" fill={ink} opacity="0.25" />
          <rect
            x="14"
            y="24"
            width="36"
            height="19"
            rx="9"
            fill="white"
            fillOpacity="0.7"
            stroke={ink}
            strokeWidth="2"
          />
          <rect
            x="20"
            y="19"
            width="24"
            height="10"
            rx="5"
            fill={accent}
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M22 33h20" {...line} opacity="0.5" />
        </g>
      );
    case "coffee":
      return (
        <g>
          <path
            d="M16 24h30v14c0 8-6 14-14 14h-2c-8 0-14-6-14-14z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M46 29h4c5 0 6 9 1 11h-5" {...line} />
          <path d="M25 18c-2-3 2-4 0-7M33 18c-2-3 2-4 0-7" {...line} opacity="0.65" />
        </g>
      );
    case "donut":
      return (
        <g>
          <circle
            cx="32"
            cy="34"
            r="18"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="32" cy="34" r="6.5" fill="var(--card, white)" stroke={ink} strokeWidth="2" />
          <path
            d="M22 24l4 2M38 22l2 4M43 33l3 2M21 38l4 1"
            {...line}
            stroke={ink}
            opacity="0.65"
          />
        </g>
      );
    case "apple":
      return (
        <g>
          <path
            d="M32 22c-8-6-18-2-20 8-3 14 8 25 19 21 11 4 22-7 19-21-2-10-12-14-18-8z"
            fill={accent}
            opacity="0.65"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M32 22c0-5 3-8 7-9M33 16c4-3 8-2 10 1" {...line} />
        </g>
      );
    case "avocado":
      return (
        <g>
          <path
            d="M32 14c9 0 14 10 14 21 0 12-6 18-14 18s-14-6-14-18c0-11 5-21 14-21z"
            fill={accent}
            opacity="0.65"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="32" cy="37" r="8" fill={ink} opacity="0.4" />
          <circle cx="32" cy="37" r="4" fill={ink} opacity="0.6" />
        </g>
      );
    case "noodle":
      return (
        <g>
          <path
            d="M14 34h36c0 11-8 18-18 18s-18-7-18-18z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M20 28c4-6 9-6 13 0s9 6 13 0M22 22c3-4 7-4 10 0s7 4 10 0" {...line} />
          <path d="M46 18l4-4M14 20l-3-3" {...line} opacity="0.6" />
        </g>
      );
    case "cake":
      return (
        <g>
          <path
            d="M14 42h36v8c0 2-2 4-4 4H18c-2 0-4-2-4-4z"
            fill={accent}
            opacity="0.65"
            stroke={ink}
            strokeWidth="2"
          />
          <path
            d="M18 42V31c0-4 4-7 8-7h12c4 0 8 3 8 7v11"
            fill="white"
            fillOpacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M28 24v-6M36 24v-6M32 18v-6" {...line} />
          <circle cx="32" cy="10" r="2.5" fill={accent} />
        </g>
      );
    case "taco":
      return (
        <g>
          <path
            d="M12 42c2-14 10-24 20-24s18 10 20 24z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M19 34c4-4 9-4 13 0M32 30c4-3 8-3 11 1" {...line} opacity="0.7" />
          <path d="M12 46c13 5 27 5 40 0" {...line} />
        </g>
      );
    case "lemon":
      return (
        <g>
          <ellipse
            cx="32"
            cy="34"
            rx="18"
            ry="14"
            fill={accent}
            opacity="0.7"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M32 34l16-12M32 34l-16-12M32 34v16" {...line} opacity="0.5" />
          <path d="M22 20c3-3 7-4 11-3" {...line} />
        </g>
      );

    case "rocket":
      return (
        <g>
          <path
            d="M32 10c9 8 13 18 13 28l-8 8h-10l-8-8c0-10 4-20 13-28z"
            fill="white"
            fillOpacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="32" cy="27" r="5" fill={accent} stroke={ink} strokeWidth="1.8" />
          <path d="M23 38l-7 8 8-2M41 38l7 8-8-2" fill={accent} />
          <path d="M28 49c1 5 3 7 4 7s3-2 4-7" fill={accent} />
        </g>
      );
    case "book":
      return (
        <g>
          <path
            d="M14 18c6-3 12-3 18 2 6-5 12-5 18-2v34c-6-3-12-3-18 2-6-5-12-5-18-2z"
            fill={accent}
            opacity="0.4"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M32 20v34" {...line} />
          <path d="M20 26h7M20 32h7M37 26h7M37 32h7" {...line} opacity="0.6" />
        </g>
      );
    case "game":
      return (
        <g>
          <rect
            x="13"
            y="23"
            width="38"
            height="22"
            rx="10"
            fill={accent}
            opacity="0.45"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M22 29v10M17 34h10" {...line} />
          <circle cx="41" cy="31" r="2.5" fill={ink} />
          <circle cx="46" cy="37" r="2.5" fill={ink} />
        </g>
      );
    case "music":
      return (
        <g>
          <path d="M27 42V19l21-4v22" {...line} />
          <ellipse cx="22" cy="45" rx="6" ry="5" fill={accent} stroke={ink} strokeWidth="1.8" />
          <ellipse cx="43" cy="40" rx="6" ry="5" fill={accent} stroke={ink} strokeWidth="1.8" />
          <path d="M27 24l21-4" {...line} />
        </g>
      );
    case "camera":
      return (
        <g>
          <path
            d="M12 24h9l4-6h14l4 6h9v28H12z"
            fill={accent}
            opacity="0.45"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle
            cx="32"
            cy="38"
            r="9"
            fill="white"
            fillOpacity="0.6"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="32" cy="38" r="4" fill={accent} />
          <circle cx="47" cy="29" r="2" fill={ink} />
        </g>
      );
    case "gift":
      return (
        <g>
          <rect
            x="14"
            y="28"
            width="36"
            height="24"
            rx="3"
            fill={accent}
            opacity="0.5"
            stroke={ink}
            strokeWidth="2"
          />
          <rect
            x="12"
            y="22"
            width="40"
            height="9"
            rx="3"
            fill={accent}
            opacity="0.7"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M32 22v30" {...line} />
          <path d="M32 22c-6-9-14-6-12 0M32 22c6-9 14-6 12 0" {...line} />
        </g>
      );
    case "key":
      return (
        <g>
          <circle cx="22" cy="31" r="9" fill="none" stroke={accent} strokeWidth="5" />
          <path d="M29 36l20 14M41 45l4-5M47 50l4-5" {...line} strokeWidth="3" />
        </g>
      );
    case "star":
      return (
        <g>
          <path
            d="M32 12l6 14 15 2-11 10 3 15-13-8-13 8 3-15-11-10 15-2z"
            fill={accent}
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      );
    case "lamp":
      return (
        <g>
          <path
            d="M16 28h32l-8-12H24z"
            fill={accent}
            opacity="0.65"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M32 28v18M24 50h16" {...line} />
          <path d="M20 34h24" {...line} opacity="0.5" />
        </g>
      );
    case "plane":
      return (
        <g>
          <path
            d="M52 18L30 54l-2-16-16-2z"
            fill={accent}
            opacity="0.6"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M52 18L28 38" {...line} />
        </g>
      );

    case "orb":
      return (
        <g>
          <circle
            cx="32"
            cy="33"
            r="18"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
          />
          <ellipse
            cx="26"
            cy="26"
            rx="6"
            ry="4"
            fill="white"
            opacity="0.45"
            transform="rotate(-30 26 26)"
          />
        </g>
      );
    case "spiral":
      return (
        <g fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round">
          <path d="M32 32c0-4 4-7 8-5s6 8 2 12-13 5-18 0-5-15 2-20 19-3 23 6" />
        </g>
      );
    case "prism":
      return (
        <g>
          <path
            d="M32 12l20 38H12z"
            fill={accent}
            opacity="0.5"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M32 12v38M22 31h20" {...line} opacity="0.6" />
        </g>
      );
    case "grid":
      return (
        <g>
          <rect
            x="14"
            y="14"
            width="36"
            height="36"
            rx="6"
            fill="none"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M26 14v36M38 14v36M14 26h36M14 38h36" {...line} opacity="0.5" />
          <rect x="26" y="26" width="12" height="12" fill={accent} />
        </g>
      );
    case "drop":
      return (
        <g>
          <path
            d="M32 12c7 10 13 17 13 24a13 13 0 01-26 0c0-7 6-14 13-24z"
            fill={accent}
            opacity="0.6"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M25 36c0 4 2 7 5 8" {...line} opacity="0.4" />
        </g>
      );
    case "bloom":
      return (
        <g>
          {[0, 45, 90, 135].map((angle) => (
            <ellipse
              key={angle}
              cx="32"
              cy="24"
              rx="5"
              ry="12"
              fill={accent}
              opacity="0.55"
              transform={`rotate(${angle} 32 34)`}
            />
          ))}
          <circle cx="32" cy="34" r="5" fill={ink} opacity="0.8" />
        </g>
      );
    case "arc":
      return (
        <g fill="none" strokeWidth="4" strokeLinecap="round">
          <path d="M14 46a18 18 0 0136 0" stroke={accent} />
          <path d="M22 46a10 10 0 0120 0" stroke={ink} opacity="0.55" />
          <circle cx="32" cy="46" r="2.5" fill={ink} />
        </g>
      );
    case "cube":
      return (
        <g>
          <path
            d="M32 12l18 10v20L32 52 14 42V22z"
            fill={accent}
            opacity="0.45"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M14 22l18 10 18-10M32 32v20" {...line} opacity="0.6" />
        </g>
      );
    case "rings":
      return (
        <g fill="none" strokeWidth="3">
          <circle cx="26" cy="34" r="13" stroke={accent} />
          <circle cx="38" cy="34" r="13" stroke={ink} opacity="0.5" />
          <circle cx="32" cy="28" r="13" stroke={accent} opacity="0.5" />
        </g>
      );
    case "gem":
      return (
        <g>
          <path
            d="M20 20h24l8 12-20 20-20-20z"
            fill={accent}
            opacity="0.55"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M20 20l12 12 12-12M12 32h40M32 32v20" {...line} opacity="0.6" />
        </g>
      );

    default:
      return (
        <g>
          <circle cx="32" cy="32" r="18" fill={accent} opacity="0.5" stroke={ink} strokeWidth="2" />
          <path d="M21 32c4-8 18-8 22 0M32 14v36" {...line} opacity="0.5" />
        </g>
      );
  }
}

/** One gallery tile: a soft background, a little light, and the drawing. */
export function AvatarArt({
  id,
  size = 64,
  color,
  decorative = true,
  className,
}: {
  id: string;
  size?: number;
  color?: string | null;
  decorative?: boolean;
  className?: string;
}) {
  const item = avatarGalleryItem(id);
  if (!item) return null;
  const palette = color ? { ...item.palette, accent: color } : item.palette;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative || undefined}
      focusable="false"
      data-avatar-id={item.id}
      className={cn("shrink-0", className)}
    >
      <rect width="64" height="64" rx="19" fill={palette.bg} />
      <circle cx="17" cy="13" r="24" fill="white" opacity="0.34" />
      <circle cx="55" cy="55" r="20" fill={palette.ink} opacity="0.05" />
      <Glyph glyph={item.glyph} palette={palette} />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="18"
        fill="none"
        stroke={palette.ink}
        strokeOpacity="0.1"
        strokeWidth="2"
      />
    </svg>
  );
}
