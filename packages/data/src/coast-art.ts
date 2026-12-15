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
    '#000000',
    'M-12 3 Q-9 -5 -13 -14 L-15 -20 Q-14 -23 -11 -21 C-9 -33 9 -33 11 -21 Q15 -24 14 -18 L12 -13 Q9 -4 13 3Z'
  ),
  shape(
    '#000000',
    'M-8 -14L-19 -16L-8 -13M-8 -12L-18 -9L-8 -11M8 -14L19 -16L8 -13M8 -12L18 -9L8 -11'
  ),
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

export function cloudBanks(partial: boolean) {
  return [
    {
      opacity: 0.36,
      d: 'M-50 72Q-20 42 17 51Q47 5 97 41Q121 32 141 56Q183 57 202 72Q65 78 -50 72Z',
    },
    {
      opacity: 0.45,
      d: 'M374 121Q401 102 428 106Q451 64 498 85Q525 37 588 81Q630 51 683 84V121Q522 128 374 121Z',
    },
    {
      opacity: 0.23,
      d: 'M-30 114Q83 70 127 96Q179 36 254 70Q339 0 432 85Q546 50 687 92V135Q236 108 -30 114Z',
    },
  ].slice(0, partial ? 2 : 3);
}
