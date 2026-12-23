/** How each of them writes on paper: one of two hands, with their own ink, size and room between the letters. */
interface Hand {
  script: 'printed' | 'joined';
  ink: string;
  size: number;
  /** In em. */
  space?: number;
}

const HANDS: Record<string, Hand> = {
  nell: { script: 'printed', ink: '#23364f', size: 1 },
  hester: { script: 'joined', ink: '#1f3f66', size: 1 },
  theo: { script: 'printed', ink: '#5a3b22', size: 0.94, space: -0.012 },
  sam: { script: 'printed', ink: '#2c5a8a', size: 1.05, space: 0.012 },
  plain: { script: 'printed', ink: '#4a4f55', size: 0.96, space: 0.03 },
  vimes: { script: 'printed', ink: '#3b3a38', size: 1.04 },
  gandalf: { script: 'joined', ink: '#33302b', size: 1.1 },
  atticus: { script: 'joined', ink: '#26303c', size: 0.98 },
  poirot: { script: 'joined', ink: '#5b3a66', size: 0.94, space: -0.01 },
  granny: { script: 'printed', ink: '#24251f', size: 1.12, space: 0.02 },
  elizabeth: { script: 'joined', ink: '#3f3324', size: 1 },
  ramotswe: { script: 'printed', ink: '#1d5a63', size: 1.03, space: 0.008 },
  jo: { script: 'printed', ink: '#2a2118', size: 1.02, space: -0.02 },
  becky: { script: 'joined', ink: '#1f4d3c', size: 1.04 },
};

export const handOf = (who: string): Hand => HANDS[who] ?? HANDS.nell;
