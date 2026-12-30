import katex from 'katex';

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'latex'; value: string; display: boolean }
  | { type: 'mathml'; value: string }
  | { type: 'chemfig'; value: string; display: boolean };

export interface SanitizedMathNode {
  tag: string;
  attrs: Record<string, string>;
  children: Array<SanitizedMathNode | string>;
}

const ALLOWED_MATHML_TAGS = new Set([
  'math',
  'mi',
  'mn',
  'mo',
  'ms',
  'mtext',
  'mspace',
  'mrow',
  'mfrac',
  'msqrt',
  'mroot',
  'msub',
  'msup',
  'msubsup',
  'munder',
  'mover',
  'munderover',
  'mtable',
  'mtr',
  'mtd',
  'mfenced',
  'mstyle',
  'mpadded',
  'mphantom',
  'mmultiscripts',
  'mprescripts',
  'none',
  'semantics',
  'annotation',
]);

const ALLOWED_MATHML_ATTRS = new Set([
  'display',
  'xmlns',
  'mathvariant',
  'mathsize',
  'stretchy',
  'symmetric',
  'fence',
  'separator',
  'lspace',
  'rspace',
  'linethickness',
  'columnalign',
  'rowalign',
  'columnspacing',
  'rowspacing',
  'accent',
  'accentunder',
  'displaystyle',
  'scriptlevel',
  'open',
  'close',
  'separators',
  'width',
  'height',
  'depth',
  'columnspan',
  'rowspan',
  'encoding',
]);

const EXPLICIT_MATH_REGEX =
  /(<math\b[^>]*>[\s\S]*?<\/math>)|(\$\$[\s\S]+?\$\$)|(\\\[[\s\S]+?\\\])|(\\\([\s\S]+?\\\))|(\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$)/g;

const CHEMFIG_CMD_REGEX = /\\chemfig\s*(?:\[[^\]]*\])?\s*\{/;

export function hasChemfigCommand(input: string): boolean {
  return !!input && CHEMFIG_CMD_REGEX.test(input);
}

/**
 * Splits a string into balanced-brace `\chemfig{...}` segments and
 * surrounding segments of `nonChemfigType` (`'latex'` or `'text'`).
 */
export function splitChemfigSegments(
  input: string,
  display: boolean,
  nonChemfigType: 'latex' | 'text',
): MathSegment[] {
  if (!input || !input.includes('\\chemfig')) {
    if (!input) return [];
    if (nonChemfigType === 'latex') {
      const trimmed = input.trim();
      return trimmed ? [{ type: 'latex', value: trimmed, display }] : [];
    }
    return [{ type: 'text', value: input }];
  }

  const out: MathSegment[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const start = input.indexOf('\\chemfig', cursor);
    if (start === -1) break;

    // Ensure `\chemfig` is not a prefix of another command name like `\chemfigx`
    let pos = start + '\\chemfig'.length;
    if (pos < input.length && /[a-zA-Z]/.test(input[pos])) {
      cursor = pos;
      continue;
    }

    // Skip optional whitespace and optional `[...]` key=val argument
    while (pos < input.length && /\s/.test(input[pos])) pos += 1;
    if (pos < input.length && input[pos] === '[') {
      let bracketDepth = 1;
      pos += 1;
      while (pos < input.length && bracketDepth > 0) {
        if (input[pos] === '\\') {
          pos += 2;
          continue;
        }
        if (input[pos] === '[') bracketDepth += 1;
        else if (input[pos] === ']') bracketDepth -= 1;
        pos += 1;
      }
      while (pos < input.length && /\s/.test(input[pos])) pos += 1;
    }

    if (pos >= input.length || input[pos] !== '{') {
      cursor = pos;
      continue;
    }

    // Scan balanced braces for the body of `\chemfig{...}`
    const bodyStart = pos + 1;
    pos = bodyStart;
    let braceDepth = 1;
    while (pos < input.length && braceDepth > 0) {
      if (input[pos] === '\\') {
        pos += 2;
        continue;
      }
      if (input[pos] === '{') braceDepth += 1;
      else if (input[pos] === '}') braceDepth -= 1;
      pos += 1;
    }

    if (braceDepth !== 0) {
      // Unclosed brace — stop extracting so raw text remains readable
      break;
    }

    const before = input.slice(cursor, start);
    if (before) {
      if (nonChemfigType === 'latex') {
        const trimmedBefore = before.trim();
        if (trimmedBefore) {
          out.push({ type: 'latex', value: trimmedBefore, display });
        }
      } else {
        out.push({ type: 'text', value: before });
      }
    }

    const body = input.slice(bodyStart, pos - 1);
    out.push({ type: 'chemfig', value: body, display });
    cursor = pos;
  }

  if (cursor < input.length) {
    const rest = input.slice(cursor);
    if (nonChemfigType === 'latex') {
      const trimmedRest = rest.trim();
      if (trimmedRest) {
        out.push({ type: 'latex', value: trimmedRest, display });
      }
    } else {
      out.push({ type: 'text', value: rest });
    }
  }

  return out;
}

export function looksLikeRawLatex(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  // Detect explicit LaTeX commands (e.g. \frac, \int, \vec, \chemfig, \rightarrow)
  // or braced super/subscripts (e.g. H_{2}O, e^{-\lambda t})
  return /\\[a-zA-Z]{2,}|[_^]\{[^}]+\}/.test(trimmed);
}

export function hasMathMarkup(input: string, autoDetectFormula = false): boolean {
  if (!input) return false;
  if (hasChemfigCommand(input)) return true;
  EXPLICIT_MATH_REGEX.lastIndex = 0;
  if (EXPLICIT_MATH_REGEX.test(input)) return true;
  if (autoDetectFormula) {
    return input.split('\n').some((line) => looksLikeRawLatex(line));
  }
  return false;
}

function parseExplicitSegments(input: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let lastIndex = 0;
  EXPLICIT_MATH_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = EXPLICIT_MATH_REGEX.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const gap = input.slice(lastIndex, match.index);
      segments.push(...splitChemfigSegments(gap, false, 'text'));
    }

    if (match[1]) {
      segments.push({ type: 'mathml', value: match[1] });
    } else if (match[2]) {
      segments.push(
        ...splitChemfigSegments(match[2].slice(2, -2).trim(), true, 'latex'),
      );
    } else if (match[3]) {
      segments.push(
        ...splitChemfigSegments(match[3].slice(2, -2).trim(), true, 'latex'),
      );
    } else if (match[4]) {
      segments.push(
        ...splitChemfigSegments(match[4].slice(2, -2).trim(), false, 'latex'),
      );
    } else if (match[5]) {
      segments.push(
        ...splitChemfigSegments(match[5].slice(1, -1).trim(), false, 'latex'),
      );
    }

    lastIndex = EXPLICIT_MATH_REGEX.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push(...splitChemfigSegments(input.slice(lastIndex), false, 'text'));
  }

  return segments;
}

export function parseMathText(
  input: string,
  autoDetectFormula = false,
): MathSegment[] {
  if (!input) return [];

  EXPLICIT_MATH_REGEX.lastIndex = 0;
  const hasExplicit = EXPLICIT_MATH_REGEX.test(input);

  if (hasExplicit) {
    return parseExplicitSegments(input);
  }

  if (!autoDetectFormula) {
    if (hasChemfigCommand(input)) {
      return splitChemfigSegments(input, false, 'text');
    }
    return [{ type: 'text', value: input }];
  }

  const lines = input.split('\n');
  const segments: MathSegment[] = [];
  lines.forEach((line, idx) => {
    if (looksLikeRawLatex(line)) {
      segments.push(...splitChemfigSegments(line.trim(), true, 'latex'));
      if (idx < lines.length - 1) {
        segments.push({ type: 'text', value: '\n' });
      }
    } else {
      segments.push({
        type: 'text',
        value: idx < lines.length - 1 ? `${line}\n` : line,
      });
    }
  });
  return segments;
}

export function latexToMathML(latex: string, displayMode = false): string {
  const trimmed = latex.trim();
  if (!trimmed) return '';
  try {
    const raw = katex.renderToString(trimmed, {
      displayMode,
      output: 'mathml',
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
    const match = raw.match(/<math[\s\S]*<\/math>/);
    return match ? match[0] : raw;
  } catch {
    return '';
  }
}

export function parseSanitizedMathML(raw: string): SanitizedMathNode | null {
  if (typeof DOMParser === 'undefined') return null;
  try {
    const wrapped = raw.includes('xmlns=')
      ? raw
      : raw.replace('<math', '<math xmlns="http://www.w3.org/1998/Math/MathML"');
    const parser = new DOMParser();
    const doc = parser.parseFromString(wrapped, 'application/xml');
    if (doc.querySelector('parsererror')) {
      const htmlDoc = parser.parseFromString(raw, 'text/html');
      const mathEl = htmlDoc.querySelector('math');
      return mathEl ? sanitizeElement(mathEl) : null;
    }
    const root = doc.documentElement;
    if (!root || root.localName.toLowerCase() !== 'math') return null;
    return sanitizeElement(root);
  } catch {
    return null;
  }
}

function sanitizeElement(el: Element): SanitizedMathNode | null {
  const tag = el.localName.toLowerCase();
  if (!ALLOWED_MATHML_TAGS.has(tag)) return null;

  const attrs: Record<string, string> = {};
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (ALLOWED_MATHML_ATTRS.has(name)) {
      attrs[attr.name] = attr.value;
    }
  }

  const children: Array<SanitizedMathNode | string> = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent ?? '';
      if (text) children.push(text);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const sanitizedChild = sanitizeElement(child as Element);
      if (sanitizedChild) children.push(sanitizedChild);
    }
  }

  return { tag, attrs, children };
}
