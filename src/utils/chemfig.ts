export type ChemBondType =
  | 'single'
  | 'double'
  | 'triple'
  | 'wedge'
  | 'wedge-rev'
  | 'dash-wedge'
  | 'dash-wedge-rev'
  | 'dotted'
  | 'none';

export interface ChemNode {
  id: number;
  x: number;
  y: number;
  label: string;
  /** True for empty attachment points (e.g. leading `-S` or trailing `C-`). */
  isAnchor: boolean;
}

export interface ChemBond {
  from: number;
  to: number;
  type: ChemBondType;
}

export interface ChemGraph {
  nodes: ChemNode[];
  bonds: ChemBond[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

export interface LabelPart {
  kind: 'base' | 'sub' | 'sup';
  text: string;
}

const DEFAULT_BOND_LEN = 38;
const MAX_NODES = 160;
const MAX_DEPTH = 14;

/**
 * Parse simple chemical formula markup into base/sub/sup segments.
 * Handles `CH_3`, `SO_{3}H`, `O^-`, `N^+`, `Fe^{3+}`, etc.
 */
export function parseChemLabelParts(raw: string): LabelPart[] {
  const parts: LabelPart[] = [];
  let i = 0;

  const pushPart = (kind: LabelPart['kind'], text: string) => {
    if (!text) return;
    const prev = parts[parts.length - 1];
    if (prev && prev.kind === kind) {
      prev.text += text;
    } else {
      parts.push({ kind, text });
    }
  };

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '_' || ch === '^') {
      const kind: LabelPart['kind'] = ch === '_' ? 'sub' : 'sup';
      i += 1;
      if (i < raw.length && raw[i] === '{') {
        let depth = 1;
        let start = i + 1;
        let j = start;
        while (j < raw.length && depth > 0) {
          if (raw[j] === '{') depth += 1;
          else if (raw[j] === '}') depth -= 1;
          j += 1;
        }
        pushPart(kind, raw.slice(start, Math.max(start, j - 1)));
        i = j;
      } else if (i < raw.length) {
        pushPart(kind, raw[i]);
        i += 1;
      }
      continue;
    }

    if (ch === '{' || ch === '}') {
      i += 1;
      continue;
    }

    if (ch === '\\') {
      // Handle simple LaTeX escapes like \oplus, \ominus, \text{...}, or space
      const rest = raw.slice(i);
      const textMatch = /^\\text\{([^}]*)\}/.exec(rest);
      if (textMatch) {
        pushPart('base', textMatch[1]);
        i += textMatch[0].length;
        continue;
      }
      if (rest.startsWith('\\oplus')) {
        pushPart('sup', '⊕');
        i += 6;
        continue;
      }
      if (rest.startsWith('\\ominus')) {
        pushPart('sup', '⊖');
        i += 7;
        continue;
      }
      if (rest.startsWith('\\bullet')) {
        pushPart('base', '•');
        i += 7;
        continue;
      }
      if (rest.startsWith('\\,')) {
        pushPart('base', ' ');
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    pushPart('base', ch);
    i += 1;
  }

  return parts;
}

export function estimateChemLabelWidth(label: string, fontSize: number): number {
  if (!label) return 0;
  const parts = parseChemLabelParts(label);
  let width = 0;
  for (const part of parts) {
    const scale = part.kind === 'base' ? 0.68 : 0.46;
    width += part.text.length * fontSize * scale;
  }
  return width;
}

/**
 * Compute how far from the node center a bond going along unit vector (dx, dy)
 * should start/end so it does not cut through the atom text.
 */
export function computeAtomClearance(
  node: ChemNode,
  dx: number,
  dy: number,
  fontSize: number,
): number {
  if (node.isAnchor || !node.label) return 0;
  const w = estimateChemLabelWidth(node.label, fontSize);
  const hw = Math.max(fontSize * 0.48, w * 0.5 + 3.2);
  const hh = fontSize * 0.58;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const tx = ax > 1e-4 ? hw / ax : Infinity;
  const ty = ay > 1e-4 ? hh / ay : Infinity;
  return Math.min(tx, ty);
}

interface ParsedBondSpec {
  type: ChemBondType;
  angleDeg: number;
  length: number;
  endIndex: number;
}

function readAngleOption(
  src: string,
  startIdx: number,
  prevAngleDeg: number,
): { angleDeg: number; length: number; endIndex: number } | null {
  if (src[startIdx] !== '[') return null;
  const closeIdx = src.indexOf(']', startIdx + 1);
  if (closeIdx === -1) return null;

  const inner = src.slice(startIdx + 1, closeIdx);
  const parts = inner.split(',');
  const rawAngle = (parts[0] ?? '').trim();
  const rawLen = (parts[1] ?? '').trim();

  let angleDeg = prevAngleDeg;
  if (rawAngle.startsWith('::')) {
    const rel = Number.parseFloat(rawAngle.slice(2));
    if (Number.isFinite(rel)) angleDeg = prevAngleDeg + rel;
  } else if (rawAngle.startsWith(':')) {
    const abs = Number.parseFloat(rawAngle.slice(1));
    if (Number.isFinite(abs)) angleDeg = abs;
  } else if (rawAngle !== '') {
    const unit = Number.parseFloat(rawAngle);
    if (Number.isFinite(unit)) {
      angleDeg = unit * 45;
    }
  }

  let length = DEFAULT_BOND_LEN;
  if (rawLen !== '') {
    const factor = Number.parseFloat(rawLen);
    if (Number.isFinite(factor) && factor > 0.2 && factor <= 5) {
      length = DEFAULT_BOND_LEN * factor;
    }
  }

  return { angleDeg, length, endIndex: closeIdx + 1 };
}

function matchBond(
  src: string,
  idx: number,
  defaultAngleDeg: number,
): ParsedBondSpec | null {
  let type: ChemBondType | null = null;
  let cursor = idx;

  if (src.startsWith('>:', cursor)) {
    type = 'dash-wedge';
    cursor += 2;
  } else if (src.startsWith('<:', cursor)) {
    type = 'dash-wedge-rev';
    cursor += 2;
  } else if (src[cursor] === '>') {
    type = 'wedge';
    cursor += 1;
  } else if (src[cursor] === '<') {
    type = 'wedge-rev';
    cursor += 1;
  } else if (src[cursor] === '-') {
    type = 'single';
    cursor += 1;
  } else if (src[cursor] === '=') {
    type = 'double';
    cursor += 1;
  } else if (src[cursor] === '~') {
    type = 'triple';
    cursor += 1;
  } else if (src[cursor] === ':') {
    type = 'dotted';
    cursor += 1;
  }

  if (!type) return null;

  const opt = readAngleOption(src, cursor, defaultAngleDeg);
  if (opt) {
    return {
      type,
      angleDeg: opt.angleDeg,
      length: opt.length,
      endIndex: opt.endIndex,
    };
  }

  return {
    type,
    angleDeg: defaultAngleDeg,
    length: DEFAULT_BOND_LEN,
    endIndex: cursor,
  };
}

function readAtomLabel(src: string, idx: number): { label: string; endIndex: number } {
  let cursor = idx;
  let label = '';

  while (cursor < src.length) {
    const ch = src[cursor];
    if (
      ch === '-' ||
      ch === '=' ||
      ch === '~' ||
      ch === '>' ||
      ch === '<' ||
      ch === ':' ||
      ch === '(' ||
      ch === ')' ||
      ch === '*' ||
      ch === '['
    ) {
      break;
    }

    if (ch === '{') {
      let depth = 1;
      let j = cursor + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '{') depth += 1;
        else if (src[j] === '}') depth -= 1;
        j += 1;
      }
      label += src.slice(cursor, j);
      cursor = j;
      continue;
    }

    if (ch === '\\') {
      const rest = src.slice(cursor);
      const textMatch = /^\\text\{[^}]*\}/.exec(rest);
      if (textMatch) {
        label += textMatch[0];
        cursor += textMatch[0].length;
        continue;
      }
      const cmdMatch = /^\\[a-zA-Z]+/.exec(rest);
      if (cmdMatch) {
        label += cmdMatch[0];
        cursor += cmdMatch[0].length;
        continue;
      }
    }

    if (ch === ' ' || ch === '\t' || ch === '\n') {
      cursor += 1;
      continue;
    }

    label += ch;
    cursor += 1;
  }

  return { label: label.trim(), endIndex: cursor };
}

function findMatchingParen(src: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < src.length; i += 1) {
    if (src[i] === '(') depth += 1;
    else if (src[i] === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Parse a `\chemfig{...}` body string into a 2D chemical graph ready for SVG rendering.
 * Supports:
 * - Single (`-`), double (`=`), triple (`~`), wedge (`>`, `<`), dashed wedge (`>:`, `<:`), dotted (`:`)
 * - Unit angles `[0..7]` (multiples of 45°), absolute `[:deg]`, relative `[::deg]`, bond length `[,factor]`
 * - Nested branches `(...)`
 * - Leading/trailing open bonds (e.g. `-S(=[2]O)(=[6]O)-OH`)
 * - Rings `*N(...)` (e.g. `*6(-=-=-=)` benzene, `*6(------)` cyclohexane)
 */
export function parseChemfig(rawInput: string): ChemGraph | null {
  const input = rawInput.trim();
  if (!input) return null;

  const nodes: ChemNode[] = [];
  const bonds: ChemBond[] = [];

  const addNode = (x: number, y: number, label: string, isAnchor = false): number => {
    const id = nodes.length;
    nodes.push({ id, x, y, label, isAnchor });
    return id;
  };

  const stepCoords = (fromId: number, angleDeg: number, length: number) => {
    const parent = nodes[fromId];
    // Standard chemfig angles go counter-clockwise from +x; SVG y grows downward.
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: parent.x + Math.cos(rad) * length,
      y: parent.y - Math.sin(rad) * length,
    };
  };

  const parseSeq = (
    src: string,
    startIdx: number,
    initialNodeId: number | null,
    initialAngle: number,
    depth: number,
  ) => {
    if (depth > MAX_DEPTH || nodes.length >= MAX_NODES) return;

    let cursor = startIdx;
    let currentId = initialNodeId;
    let currentAngle = initialAngle;

    while (cursor < src.length && nodes.length < MAX_NODES) {
      while (cursor < src.length && /\s/.test(src[cursor])) cursor += 1;
      if (cursor >= src.length) break;

      // Branch: (...)
      if (src[cursor] === '(') {
        const closeIdx = findMatchingParen(src, cursor);
        if (closeIdx === -1) break;
        const branchBody = src.slice(cursor + 1, closeIdx);
        if (currentId === null) {
          currentId = addNode(0, 0, '', true);
        }
        parseSeq(branchBody, 0, currentId, currentAngle, depth + 1);
        cursor = closeIdx + 1;
        continue;
      }

      // Ring: *N(...)
      if (src[cursor] === '*') {
        const ringMatch = /^\*(\d+)\(/.exec(src.slice(cursor));
        if (ringMatch) {
          const sides = Math.max(3, Math.min(10, Number.parseInt(ringMatch[1], 10)));
          const openParen = cursor + ringMatch[0].length - 1;
          const closeParen = findMatchingParen(src, openParen);
          if (closeParen !== -1) {
            const body = src.slice(openParen + 1, closeParen);
            const exterior = 360 / sides;
            const ringVerts: number[] = [];

            if (currentId === null) {
              currentId = addNode(0, 0, '', true);
            }
            ringVerts.push(currentId);

            // Start going up-right for upright hexagonal/pentagonal rings
            let edgeAngle = currentAngle + 90 - 180 / sides;
            let bc = 0;
            let vertexIdx = 0;

            while (bc < body.length && vertexIdx < sides && nodes.length < MAX_NODES) {
              while (bc < body.length && /\s/.test(body[bc])) bc += 1;
              if (bc >= body.length) break;

              const atom = readAtomLabel(body, bc);
              if (atom.label) {
                nodes[ringVerts[vertexIdx]].label = atom.label;
                nodes[ringVerts[vertexIdx]].isAnchor = false;
                bc = atom.endIndex;
                continue;
              }

              if (body[bc] === '(') {
                const bClose = findMatchingParen(body, bc);
                if (bClose === -1) break;
                const bBody = body.slice(bc + 1, bClose);
                // Default branch angle points outward from the ring vertex
                const outward = edgeAngle - (90 + exterior / 2);
                parseSeq(bBody, 0, ringVerts[vertexIdx], outward, depth + 1);
                bc = bClose + 1;
                continue;
              }

              const bSpec = matchBond(body, bc, edgeAngle);
              if (bSpec) {
                const nextVertexIdx = vertexIdx + 1;
                if (nextVertexIdx < sides) {
                  const pt = stepCoords(ringVerts[vertexIdx], edgeAngle, DEFAULT_BOND_LEN);
                  const nid = addNode(pt.x, pt.y, '', true);
                  ringVerts.push(nid);
                  bonds.push({ from: ringVerts[vertexIdx], to: nid, type: bSpec.type });
                } else {
                  bonds.push({ from: ringVerts[vertexIdx], to: ringVerts[0], type: bSpec.type });
                }
                vertexIdx = nextVertexIdx;
                edgeAngle += exterior;
                bc = bSpec.endIndex;
                continue;
              }

              bc += 1;
            }

            // Close ring automatically if fewer bonds were specified
            while (ringVerts.length < sides && nodes.length < MAX_NODES) {
              const lastId = ringVerts[ringVerts.length - 1];
              const pt = stepCoords(lastId, edgeAngle, DEFAULT_BOND_LEN);
              const nid = addNode(pt.x, pt.y, '', true);
              ringVerts.push(nid);
              bonds.push({ from: lastId, to: nid, type: 'single' });
              edgeAngle += exterior;
            }
            if (vertexIdx < sides && ringVerts.length >= 3) {
              const alreadyClosed = bonds.some(
                (b) =>
                  (b.from === ringVerts[ringVerts.length - 1] && b.to === ringVerts[0]) ||
                  (b.to === ringVerts[ringVerts.length - 1] && b.from === ringVerts[0]),
              );
              if (!alreadyClosed) {
                bonds.push({ from: ringVerts[ringVerts.length - 1], to: ringVerts[0], type: 'single' });
              }
            }

            currentId = ringVerts[0];
            cursor = closeParen + 1;
            continue;
          }
        }
      }

      // Bond: -, =, ~, >, <, >:, <:, :
      const bond = matchBond(src, cursor, currentAngle);
      if (bond) {
        if (currentId === null) {
          currentId = addNode(0, 0, '', true);
        }
        cursor = bond.endIndex;
        const nextAtom = readAtomLabel(src, cursor);
        const pt = stepCoords(currentId, bond.angleDeg, bond.length);
        const nextId = addNode(pt.x, pt.y, nextAtom.label, !nextAtom.label);
        bonds.push({ from: currentId, to: nextId, type: bond.type });
        currentId = nextId;
        currentAngle = bond.angleDeg;
        if (nextAtom.endIndex > cursor) {
          cursor = nextAtom.endIndex;
        }
        continue;
      }

      // Atom label
      const atom = readAtomLabel(src, cursor);
      if (atom.label) {
        if (currentId === null) {
          currentId = addNode(0, 0, atom.label, false);
        } else if (nodes[currentId].isAnchor) {
          nodes[currentId].label = atom.label;
          nodes[currentId].isAnchor = false;
        } else {
          // Adjacent atom without explicit bond: attach with implicit invisible spacer
          const pt = stepCoords(currentId, currentAngle, DEFAULT_BOND_LEN * 0.72);
          currentId = addNode(pt.x, pt.y, atom.label, false);
        }
        cursor = atom.endIndex;
        continue;
      }

      // Skip unrecognized single char to avoid infinite loops
      cursor += 1;
    }
  };

  parseSeq(input, 0, null, 0, 0);

  if (nodes.length === 0) return null;

  const fontSize = 15;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const hw = n.isAnchor ? 4 : Math.max(10, estimateChemLabelWidth(n.label, fontSize) * 0.5 + 6);
    const hh = n.isAnchor ? 4 : fontSize * 0.78 + 4;
    if (n.x - hw < minX) minX = n.x - hw;
    if (n.x + hw > maxX) maxX = n.x + hw;
    if (n.y - hh < minY) minY = n.y - hh;
    if (n.y + hh > maxY) maxY = n.y + hh;
  }

  return {
    nodes,
    bonds,
    bounds: { minX, minY, maxX, maxY },
  };
}
