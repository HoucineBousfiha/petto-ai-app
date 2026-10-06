import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/theme";

// One burst of paper confetti: squares, strips and dots fly out from a point,
// flutter down slowed by the air, and fade. It plays once and then unmounts.

/** How long each piece is in the air, in ms. */
const DURATION = 3000;
/** Pull down and air resistance, per second: falls settle to GRAVITY / DRAG px/s. */
const GRAVITY = 700;
const DRAG = 2;
/** The last part of the flight, as a fraction, over which pieces fade out. */
const FADE = 0.3;
const COUNT = 40;

type Piece = {
  /** Which way it leaves, and how far past the burst's rim it starts. */
  dx: number;
  dy: number;
  offset: number;
  /** How fast it leaves, in px/s. */
  vx: number;
  vy: number;
  width: number;
  height: number;
  round: boolean;
  /** Turns per second, in degrees: flat, and end over end (the flutter). */
  spin: number;
  flip: number;
  /** A side-to-side drift as it falls. */
  sway: number;
  swayRate: number;
  phase: number;
  delay: number;
  /** Which of the colours it takes. */
  tone: number;
};

/** A seeded random (mulberry32), so the burst is the same every time and rendering stays pure. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = seeded(11);
const between = (min: number, max: number) => min + random() * (max - min);

const PIECES: Piece[] = Array.from({ length: COUNT }, (_, i) => {
  // Up and out in a fan, from the rim of whatever it bursts from.
  const angle = (between(-150, -30) * Math.PI) / 180;
  const speed = between(340, 680);
  const kind = i % 3; // a square, a strip, a dot
  const size = between(7, 10);
  return {
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    offset: between(0, 14),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    width: kind === 1 ? size * 0.55 : size,
    height: kind === 1 ? size * 1.7 : size,
    round: kind === 2,
    spin: between(-320, 320),
    flip: between(260, 620),
    sway: between(6, 16),
    swayRate: between(3, 6),
    phase: between(0, Math.PI * 2),
    delay: between(0, 140),
    tone: i % 5,
  };
});

function ConfettiPiece({
  piece,
  color,
  originX,
  originY,
  radius,
  delay,
}: {
  piece: Piece;
  color: string;
  originX: number;
  originY: number;
  radius: number;
  delay: number;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay + piece.delay,
      withTiming(1, { duration: DURATION, easing: Easing.linear }),
    );
  }, [progress, delay, piece.delay]);

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    const t = (p * DURATION) / 1000;
    // Launched with drag: it slows, then falls at a steady speed.
    const slowed = (1 - Math.exp(-DRAG * t)) / DRAG;
    const terminal = GRAVITY / DRAG;
    const start = radius + piece.offset;
    const x =
      piece.dx * start +
      piece.vx * slowed +
      Math.sin(t * piece.swayRate + piece.phase) * piece.sway * Math.min(1, t * 2);
    const y = piece.dy * start + terminal * t + (piece.vy - terminal) * slowed;
    return {
      opacity: p === 0 ? 0 : p < 1 - FADE ? 1 : (1 - p) / FADE,
      transform: [
        { perspective: 600 },
        { translateX: x },
        { translateY: y },
        { scale: Math.min(1, 0.4 + t * 6) },
        { rotate: `${piece.spin * t}deg` },
        { rotateX: `${piece.flip * t}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: originX - piece.width / 2,
          top: originY - piece.height / 2,
          width: piece.width,
          height: piece.height,
          borderRadius: piece.round ? piece.width / 2 : 1.5,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/**
 * A burst of confetti from (`originX`, `originY`) in the parent's space, after
 * `delay` ms. Pieces start just past `radius`, so they come out from behind
 * something round there, like a portrait. Fill the screen with its parent: it
 * draws over what's there and lets every touch through. Nothing plays when the
 * device asks for reduced motion.
 */
export function Confetti({
  originX,
  originY,
  radius = 0,
  delay = 0,
}: {
  originX: number;
  originY: number;
  radius?: number;
  delay?: number;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [finished, setFinished] = useState(false);
  const tones = [colors.primary, colors.accent, colors.success, colors.sunny, colors.error];

  useEffect(() => {
    const timer = setTimeout(() => setFinished(true), delay + DURATION + 400);
    return () => clearTimeout(timer);
  }, [delay]);

  if (reduceMotion || finished) return null;

  return (
    <View pointerEvents="none" className="absolute inset-0">
      {PIECES.map((piece, index) => (
        <ConfettiPiece
          key={index}
          piece={piece}
          color={tones[piece.tone]}
          originX={originX}
          originY={originY}
          radius={radius}
          delay={delay}
        />
      ))}
    </View>
  );
}
