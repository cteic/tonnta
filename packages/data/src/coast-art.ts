interface CoastPath {
  d: string;
  fill: string;
}

const ink = '#102f40';
const cream = '#fff1cc';

function shape(fill: string, d: string): CoastPath {
  return { fill, d };
}

const lion = [
  shape(
    ink,
    'M-12 3 Q-9 -5 -13 -14 L-15 -20 Q-14 -23 -11 -21 C-9 -33 9 -33 11 -21 Q15 -24 14 -18 L12 -13 Q9 -4 13 3Z'
  ),
  shape('#876454', 'M-10 2 Q-6 -6 -11 -17 C-13 -32 10 -32 11 -19 Q8 -8 10 2Z'),
  shape('#bc9069', 'M-10 -18 Q-8 -31 5 -26 Q-4 -25 -3 -17Z M-6 3 Q-7 -10 1 -11 Q7 -11 7 3Z'),
  shape(
    ink,
    'M-8 -19a2.3 2.6 0 1 0 4.6 0a2.3 2.6 0 1 0 -4.6 0 M3 -19a2.3 2.6 0 1 0 4.6 0a2.3 2.6 0 1 0 -4.6 0'
  ),
  shape(cream, 'M-7 -20h1.5v1.5H-7M4 -20h1.5v1.5H4 M0 -16 C-9 -20 -10 -7 0 -10 C10 -7 9 -20 0 -16'),
  shape(ink, 'M-3 -16 Q0 -18 3 -16 Q0 -10 -3 -16 M-.5 -14h1v4h-1'),
  shape(cream, 'M-4 -14L-18 -16L-5 -13M-4 -12L-17 -9L-4 -11M4 -14L18 -16L5 -13M4 -12L17 -9L4 -11'),
];

const porpoise = [
  shape(
    ink,
    'M-18 3 Q-12 -4 -6 -5 L-7 -11 Q-2 -10 2 -6 C15 -8 24 -2 26 4 Q26 7 19 6 Q7 3 2 5 L-5 10 L-3 5 Q-11 4 -18 6 Q-21 10 -27 10 L-23 5 L-27 0 Q-21 0 -18 3'
  ),
  shape('#5b93a5', 'M-18 4 Q-4 -11 16 -2 Q19 -1 21 2 Q4 -2 -18 4'),
  shape('#cce8df', 'M-13 4 Q-2 0 10 2 L24 5 Q14 5 7 3 L-2 8 L1 4Z'),
  shape(cream, 'M16 1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0'),
];

export function coastArt(kind: 'buoy' | 'lion' | 'porpoise', night: boolean): CoastPath[] {
  if (kind === 'lion') return lion;
  if (kind === 'porpoise') return porpoise;
  return [
    shape(ink, 'M-14 2V-4H-12L-9 -20L-2 -23V-34H2V-23L9 -20L12 -4H14V2Z'),
    shape('#ff743b', 'M-10 -4L-7 -19Q0 -22 7 -19L10 -4Z'),
    shape(cream, 'M-8 -15H8L9 -10H-9Z'),
    shape('#943920', 'M4 -19L7 -18L10 -4H6Z'),
    shape('#ffb15e', 'M-8 -5L-6 -19H-4L-6 -5Z'),
    shape(ink, 'M-4 -32V-37A4 4 0 0 1 4 -37V-32Z'),
    shape(night ? '#ffdf84' : '#ff922f', 'M-2.7 -34V-37A2.7 2.7 0 0 1 2.7 -37V-34Z'),
    shape(cream, 'M-1.6 -35V-38H0V-35Z M-14 0Q0 2 14 0Q3 5 -14 0'),
  ];
}
