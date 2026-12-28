"use client";

import React from "react";
import { motion } from "motion/react";

/**
 * Open-source lucide-animated style micro-animated SVG icons built with motion/react.
 * Trigger animations via `active` / `filled` state or parent/self hover.
 */

export function AnimatedPenIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ rotate: [0, -14, 10, -4, 0], y: [0, -1.5, 0] }}
      transition={{ duration: 0.45, ease: "easeInOut" }}
    >
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <motion.path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />
    </motion.svg>
  );
}

export function AnimatedSendIcon({
  className = "h-3.5 w-3.5",
  sending = false,
}: {
  className?: string;
  sending?: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      initial={false}
      animate={sending ? { x: [0, 3, -1, 0], y: [0, -3, 1, 0] } : { x: 0, y: 0 }}
      whileHover={{ x: [0, 3, 0], y: [0, -3, 0], scale: [1, 1.08, 1] }}
      transition={{
        duration: 0.45,
        repeat: sending ? Infinity : 0,
        ease: "easeInOut",
      }}
    >
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" />
      <path d="m21.854 2.147-10.94 10.939" />
    </motion.svg>
  );
}

export function AnimatedStarIcon({
  className = "h-3.5 w-3.5",
  filled = false,
}: {
  className?: string;
  filled?: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill={filled ? "#FBBF24" : "none"}
      stroke={filled ? "#F59E0B" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      key={filled ? "starred" : "unstarred"}
      initial={false}
      animate={{ scale: 1, rotate: 0 }}
      whileHover={{ scale: 1.22, rotate: filled ? 12 : -12 }}
      whileTap={{ scale: 0.85 }}
      transition={{ type: "spring", stiffness: 460, damping: 16 }}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </motion.svg>
  );
}

export function AnimatedTrashIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      initial="rest"
      whileHover="hover"
      animate="rest"
    >
      <motion.g
        initial={false}
        variants={{
          rest: { y: 0, rotate: 0 },
          hover: { y: -1.8, rotate: -13 },
        }}
        transition={{ type: "spring", stiffness: 420, damping: 16 }}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </motion.g>
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </motion.svg>
  );
}

export function AnimatedReplyIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ x: [0, -3, 0] }}
      transition={{ duration: 0.35, ease: "easeInOut" }}
    >
      <polyline points="9 17 4 12 9 7" />
      <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
    </motion.svg>
  );
}

export function AnimatedForwardIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ x: [0, 3, 0] }}
      transition={{ duration: 0.35, ease: "easeInOut" }}
    >
      <polyline points="15 17 20 12 15 7" />
      <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
    </motion.svg>
  );
}

export function AnimatedEnvelopeIcon({
  className = "h-3.5 w-3.5",
  open = false,
}: {
  className?: string;
  open?: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ y: -1, scale: 1.08 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
    >
      {open ? (
        <>
          <path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z" />
          <path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10" />
        </>
      ) : (
        <>
          <rect width="20" height="16" x="2" y="4" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </>
      )}
    </motion.svg>
  );
}

export function AnimatedVaultLockIcon({
  className = "h-4 w-4",
  unlocked = false,
}: {
  className?: string;
  unlocked?: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ scale: 1.08 }}
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <motion.path
        initial={false}
        d={unlocked ? "M7 11V7a5 5 0 0 1 9.9-1" : "M7 11V7a5 5 0 0 1 10 0v4"}
        animate={{ y: unlocked ? -1.5 : 0 }}
        transition={{ type: "spring", stiffness: 360, damping: 18 }}
      />
    </motion.svg>
  );
}

export function AnimatedSparklesIcon({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ rotate: [0, 14, -10, 0], scale: [1, 1.16, 1] }}
      transition={{ duration: 0.45, ease: "easeInOut" }}
    >
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <path d="M20 3v4" />
      <path d="M22 5h-4" />
      <path d="M4 17v2" />
      <path d="M5 18H3" />
    </motion.svg>
  );
}

export function AnimatedFullscreenIcon({
  className = "h-3.5 w-3.5",
  expanded = false,
}: {
  className?: string;
  expanded?: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      whileHover={{ scale: expanded ? 0.9 : 1.14 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
    >
      {expanded ? (
        <>
          <polyline points="4 14 10 14 10 20" />
          <polyline points="20 10 14 10 14 4" />
          <line x1="14" x2="21" y1="10" y2="3" />
          <line x1="3" x2="10" y1="21" y2="14" />
        </>
      ) : (
        <>
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" x2="14" y1="3" y2="10" />
          <line x1="3" x2="10" y1="21" y2="14" />
        </>
      )}
    </motion.svg>
  );
}
