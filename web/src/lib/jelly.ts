import type { Transition } from "framer-motion";

/**
 * Tactile "Agar-Agar" (squishy jelly) spring physics presets.
 * Volume-preserving squash & stretch (scaleX > 1, scaleY < 1 on press)
 * paired with underdamped springs for playful, high-craft tactile feedback.
 */
export const JELLY_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 14,
  mass: 0.72,
};

export const JELLY_SPRING_SOFT: Transition = {
  type: "spring",
  stiffness: 290,
  damping: 16,
  mass: 0.88,
};

export const JELLY_TAB_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 19,
  mass: 0.78,
};

export const JELLY_CHART_SPRING: Transition = {
  type: "spring",
  stiffness: 240,
  damping: 13,
  mass: 0.82,
};

export const JELLY_BTN = {
  whileHover: { scaleX: 1.035, scaleY: 1.02, y: -2 },
  whileTap: { scaleX: 1.085, scaleY: 0.88, y: 1.5 },
  transition: JELLY_SPRING,
} as const;

export const JELLY_PILL = {
  whileHover: { scaleX: 1.05, scaleY: 1.025, y: -2 },
  whileTap: { scaleX: 1.1, scaleY: 0.86, y: 1 },
  transition: JELLY_SPRING,
} as const;

export const JELLY_CARD = {
  whileHover: { scaleX: 1.015, scaleY: 1.012, y: -4 },
  whileTap: { scaleX: 1.028, scaleY: 0.968, y: 0 },
  transition: JELLY_SPRING_SOFT,
} as const;

export const JELLY_SCULPTURE = {
  whileHover: { scaleX: 1.026, scaleY: 0.986, y: -4 },
  whileTap: { scaleX: 1.075, scaleY: 0.9, y: 5 },
  transition: {
    type: "spring",
    stiffness: 310,
    damping: 11,
    mass: 0.85,
  } as Transition,
} as const;

export const JELLY_GEM = {
  whileHover: { scaleX: 1.14, scaleY: 0.9, y: -3 },
  whileTap: { scaleX: 1.2, scaleY: 0.82, y: 1 },
  transition: JELLY_SPRING,
} as const;
