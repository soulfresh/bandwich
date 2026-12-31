import { safeString } from './text.js';

const CODES = {
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  gray: 90,
} as const;

export type ColorName = keyof typeof CODES;

/**
 * Text waiting to be coloured. The logger decides whether to add the colour,
 * so the same call works in plain and JSON output. In a template string it
 * becomes its plain text.
 */
export class StyledText {
  readonly text: string;
  private readonly open: string;
  private readonly close: string;

  constructor(text: string, open: string, close: string) {
    this.text = text;
    this.open = open;
    this.close = close;
  }

  toAnsi(): string {
    return `${this.open}${this.text}${this.close}`;
  }

  toString(): string {
    return this.text;
  }
}

type Style = (value: unknown) => StyledText;

const BOLD_ON = '\x1b[1m';
const BOLD_OFF = '\x1b[22m';
const COLOR_OFF = '\x1b[39m';

export const bold: Style = (value) => new StyledText(safeString(value), BOLD_ON, BOLD_OFF);

function color(name: ColorName): Style & { bold: Style } {
  const on = `\x1b[${CODES[name]}m`;
  return Object.assign((value: unknown) => new StyledText(safeString(value), on, COLOR_OFF), {
    bold: (value: unknown) => new StyledText(safeString(value), on + BOLD_ON, BOLD_OFF + COLOR_OFF),
  });
}

export const red = color('red');
export const green = color('green');
export const yellow = color('yellow');
export const blue = color('blue');
export const magenta = color('magenta');
export const cyan = color('cyan');
export const gray = color('gray');

export const colorsByName = { red, green, yellow, blue, magenta, cyan, gray } as const;
