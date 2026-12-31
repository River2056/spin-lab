import { emptyBoard, type Action, type Setup } from './rules.ts';

function stencil(rows: string[], first: Setup['first'], queue: Setup['queue'], mirror = false): Setup {
  const board = emptyBoard();
  rows.forEach((line, i) => {
    const row = [...line].map(c => c === '#' ? 'stack' as const : null);
    board[board.length - rows.length + i] = mirror ? row.reverse() : row;
  });
  return {board, first, queue};
}

export const fixture = () => stencil(['..#..#....','###...####','####.#####'],'T',['I','O','S','Z','J','L']);

// O replaces the missing pair of two-cell ledges; skipping it leaves both rows incomplete.
export const buildFixture = (variant: number) => stencil(['..#..#....','..#...####','..##.#####'],'O',['T'],variant === 1);

// Same queue and entry difficulty; the surrounding columns have different heights.
export const findFixture = (variant: number) => variant === 0
  ? stencil(['#.........','##....#...','###..###..','###...##..','####.###..'],'O',['T'])
  : stencil(['.......#..','......##..','###..###..','###...##..','####.###..'],'O',['T'],true);

export const WELL = {x:9, depth:19}; // Zero-based inclusive: the shaft reaches the floor.
export const wellFixture = () => stencil(['##........','####......','######....'],'O',['I','O']);

export const buildSetup = (variant: number): Action[] => [
  ...Array<Action>(4).fill(variant === 0 ? 'left' : 'right'), 'hard',
];
export const buildEntry = (variant: number): Action[] => [
  ...(variant === 0 ? ['left','cw'] as const : ['right','right','ccw'] as const),
  ...Array<Action>(17).fill('soft'), variant === 0 ? 'cw' : 'ccw',
];