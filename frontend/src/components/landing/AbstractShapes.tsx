"use client";

import { motion } from "framer-motion";

export function AbstractShapes() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-6 -z-10 overflow-visible sm:-inset-10"
    >
      {/* Soft cool-blue ambient glow */}
      <div className="absolute right-[4%] top-[8%] h-[78%] w-[82%] rounded-full bg-[radial-gradient(circle_at_center,rgba(10,77,162,0.14),rgba(237,244,252,0.45)_58%,transparent_76%)] blur-2xl" />

      {/* Flowing organic navy & soft-blue ribbon SVG */}
      <motion.svg
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        viewBox="0 0 680 560"
        fill="none"
        className="h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id="pf-accent-grad" x1="80" y1="60" x2="580" y2="490" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--pf-accent)" />
            <stop offset="100%" stopColor="var(--pf-accent-hover)" />
          </linearGradient>
          <linearGradient id="pf-info-grad" x1="140" y1="40" x2="620" y2="440" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--pf-info-bg)" />
            <stop offset="60%" stopColor="#C8DDF6" />
            <stop offset="100%" stopColor="#9ABCE8" />
          </linearGradient>
          <linearGradient id="pf-silver-grad" x1="40" y1="200" x2="540" y2="520" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--pf-border)" />
            <stop offset="100%" stopColor="#D6DAE3" />
          </linearGradient>
        </defs>

        {/* Back soft silver-border organic shape */}
        <motion.path
          d="M115 110C185 38 335 18 455 68C580 120 650 245 612 362C574 478 422 528 282 496C142 464 38 368 42 252C45 178 72 154 115 110Z"
          fill="url(#pf-silver-grad)"
          opacity="0.65"
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Flowing cool ice-blue wave */}
        <motion.path
          d="M175 72C265 24 410 38 518 112C616 179 656 292 595 390C536 485 392 504 274 452C174 408 110 326 112 224C114 148 134 94 175 72Z"
          fill="url(#pf-info-grad)"
          opacity="0.72"
          animate={{ y: [0, 7, 0], rotate: [0, 0.8, 0] }}
          transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Primary navy sculpted arc */}
        <motion.path
          d="M250 112C352 68 488 94 562 182C628 260 612 384 522 440C436 494 316 462 246 392C178 324 162 150 250 112Z"
          fill="url(#pf-accent-grad)"
          opacity="0.88"
          animate={{ y: [0, -5, 0], rotate: [0, -0.6, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />

        {/* Subtle flowing highlight ribbon */}
        <path
          d="M90 320C140 245 235 230 330 265C425 300 520 278 605 188"
          stroke="var(--pf-surface)"
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </motion.svg>
    </div>
  );
}
