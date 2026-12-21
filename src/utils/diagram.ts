export const DIAGRAM_WIDTH = 360;
export const DIAGRAM_HEIGHT = 160;
export const DIAGRAM_SNAP_STEP = 12;
export const MAX_DIAGRAM_BYTES = 8192;
export const MAX_DIAGRAM_ELEMENTS = 80;
export const MAX_PATH_POINTS = 96; // 48 vertices max per freehand stroke

export type DiagramColor = 'ink' | 'accent' | 'amber' | 'rose' | 'teal' | 'sky';
export type DiagramFill = 'none' | 'tint' | 'hatch';

export type StampCategory =
  | 'All'
  | 'Mechanics'
  | 'Optics & EM'
  | 'Maths'
  | 'Chemistry'
  | 'Basics';

export type StampKey =
  // Mechanics & COM
  | 'hollow_sphere'
  | 'solid_sphere'
  | 'hollow_hemi'
  | 'solid_hemi'
  | 'disc_wheel'
  | 'ring_annulus'
  | 'cylinder'
  | 'solid_cone'
  | 'rod_bar'
  | 'com_dot'
  | 'wedge_incline'
  | 'pulley'
  | 'spring'
  | 'block_mass'
  | 'pendulum'
  | 'ground_hatch'
  // Optics & Electricity
  | 'concave_mirror'
  | 'convex_mirror'
  | 'convex_lens'
  | 'concave_lens'
  | 'resistor'
  | 'capacitor'
  | 'battery'
  | 'inductor'
  | 'charge_pos'
  | 'charge_neg'
  // Maths & Geometry
  | 'circle'
  | 'concentric'
  | 'axes_xy'
  | 'parabola'
  | 'ellipse'
  | 'right_angle'
  | 'angle_arc'
  | 'tangent_circle'
  // Chemistry
  | 'benzene'
  | 'cyclohexane'
  | 'orbital_p'
  | 'energy_curve'
  // Basics
  | 'rect'
  | 'triangle';

export interface StampElement {
  id: string;
  t: 's';
  k: StampKey;
  x: number; // center x
  y: number; // center y
  w: number;
  h: number;
  r: number; // rotation degrees
  c: DiagramColor;
  f: DiagramFill;
  d: 0 | 1; // 1 = dashed
}

export interface LineElement {
  id: string;
  t: 'l';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  a: 0 | 1 | 2; // 0: line, 1: arrow end, 2: double arrow (dimension)
  d: 0 | 1;
  c: DiagramColor;
}

export interface PathElement {
  id: string;
  t: 'p';
  p: number[]; // flattened [x0, y0, x1, y1, ...]
  c: DiagramColor;
  d: 0 | 1;
}

export interface TextElement {
  id: string;
  t: 'x';
  x: number;
  y: number;
  s: string;
  sz: number;
  c: DiagramColor;
}

export type DiagramElement =
  | StampElement
  | LineElement
  | PathElement
  | TextElement;

export interface DiagramDoc {
  v: 1;
  w: number;
  h: number;
  els: DiagramElement[];
}

export interface DiagramColorDef {
  id: DiagramColor;
  label: string;
  light: string;
  dark: string;
  tintLight: string;
  tintDark: string;
}

export const DIAGRAM_COLORS: DiagramColorDef[] = [
  {
    id: 'ink',
    label: 'Ink',
    light: '#1e293b',
    dark: '#f1f5f9',
    tintLight: 'rgba(30, 41, 59, 0.12)',
    tintDark: 'rgba(241, 245, 249, 0.14)',
  },
  {
    id: 'accent',
    label: 'Indigo',
    light: '#4f46e5',
    dark: '#a5b4fc',
    tintLight: 'rgba(79, 70, 229, 0.14)',
    tintDark: 'rgba(165, 180, 252, 0.18)',
  },
  {
    id: 'amber',
    label: 'Amber',
    light: '#b45309',
    dark: '#fcd34d',
    tintLight: 'rgba(217, 119, 6, 0.16)',
    tintDark: 'rgba(252, 211, 77, 0.18)',
  },
  {
    id: 'rose',
    label: 'Rose',
    light: '#be123c',
    dark: '#fda4af',
    tintLight: 'rgba(225, 29, 72, 0.14)',
    tintDark: 'rgba(253, 164, 175, 0.18)',
  },
  {
    id: 'teal',
    label: 'Teal',
    light: '#0f766e',
    dark: '#5eead4',
    tintLight: 'rgba(13, 148, 136, 0.14)',
    tintDark: 'rgba(94, 234, 212, 0.18)',
  },
  {
    id: 'sky',
    label: 'Sky',
    light: '#0369a1',
    dark: '#7dd3fc',
    tintLight: 'rgba(2, 132, 199, 0.14)',
    tintDark: 'rgba(125, 211, 252, 0.18)',
  },
];

const COLOR_MAP = new Map<DiagramColor, DiagramColorDef>(
  DIAGRAM_COLORS.map((def) => [def.id, def]),
);

export function resolveDiagramStroke(c: DiagramColor, isDark: boolean): string {
  const def = COLOR_MAP.get(c) || DIAGRAM_COLORS[0];
  return isDark ? def.dark : def.light;
}

export function resolveDiagramTint(c: DiagramColor, isDark: boolean): string {
  const def = COLOR_MAP.get(c) || DIAGRAM_COLORS[0];
  return isDark ? def.tintDark : def.tintLight;
}

export interface StampDefinition {
  key: StampKey;
  label: string;
  category: Exclude<StampCategory, 'All'>;
  keywords: string[];
  defaultW: number;
  defaultH: number;
  defaultFill: DiagramFill;
  defaultColor: DiagramColor;
  supportsFill: boolean;
}

export const STAMP_CATEGORIES: StampCategory[] = [
  'All',
  'Mechanics',
  'Optics & EM',
  'Maths',
  'Chemistry',
  'Basics',
];

export const JEE_STAMPS: StampDefinition[] = [
  // Mechanics & COM
  {
    key: 'hollow_sphere',
    label: 'Hollow Sphere',
    category: 'Mechanics',
    keywords: ['hollow', 'sphere', 'shell', 'spherical shell', 'com', 'moment of inertia', 'thin', '2/3mr2'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'solid_sphere',
    label: 'Solid Sphere',
    category: 'Mechanics',
    keywords: ['solid', 'sphere', 'ball', 'com', 'moment of inertia', '2/5mr2', 'gravitation'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'hatch',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'hollow_hemi',
    label: 'Hollow Hemisphere',
    category: 'Mechanics',
    keywords: ['hollow', 'hemisphere', 'hemi', 'shell', 'bowl', 'dome', 'com', 'r/2', 'centre of mass'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'solid_hemi',
    label: 'Solid Hemisphere',
    category: 'Mechanics',
    keywords: ['solid', 'hemisphere', 'hemi', 'dome', 'com', '3r/8', 'centre of mass', 'center of mass'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'hatch',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'com_dot',
    label: 'COM Marker',
    category: 'Mechanics',
    keywords: ['com', 'center of mass', 'centre of mass', 'centroid', 'dot', 'point', 'cg', 'origin'],
    defaultW: 16,
    defaultH: 16,
    defaultFill: 'tint',
    defaultColor: 'amber',
    supportsFill: false,
  },
  {
    key: 'disc_wheel',
    label: 'Disc / Wheel',
    category: 'Mechanics',
    keywords: ['disc', 'disk', 'wheel', 'rolling', 'rotational', 'cylinder', 'mr2/2', 'inertia'],
    defaultW: 72,
    defaultH: 72,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'ring_annulus',
    label: 'Ring / Annular Disc',
    category: 'Mechanics',
    keywords: ['ring', 'annular', 'annulus', 'washer', 'hoop', 'hollow cylinder', 'mr2'],
    defaultW: 76,
    defaultH: 76,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'cylinder',
    label: 'Cylinder',
    category: 'Mechanics',
    keywords: ['cylinder', 'drum', 'pipe', 'rotational', 'fluid', 'piston', 'solid', 'hollow'],
    defaultW: 60,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'solid_cone',
    label: 'Solid Cone',
    category: 'Mechanics',
    keywords: ['cone', 'solid cone', 'hollow cone', 'com', 'h/4', 'h/3', 'centre of mass'],
    defaultW: 78,
    defaultH: 84,
    defaultFill: 'hatch',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'rod_bar',
    label: 'Uniform Rod',
    category: 'Mechanics',
    keywords: ['rod', 'bar', 'beam', 'plank', 'torque', 'l/2', 'ml2/12', 'ml2/3', 'lever'],
    defaultW: 132,
    defaultH: 14,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'wedge_incline',
    label: 'Wedge / Incline',
    category: 'Mechanics',
    keywords: ['wedge', 'incline', 'inclined plane', 'ramp', 'nlm', 'friction', 'slope', 'theta'],
    defaultW: 120,
    defaultH: 64,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'pulley',
    label: 'Pulley',
    category: 'Mechanics',
    keywords: ['pulley', 'atwood', 'string', 'tension', 'nlm', 'constraint', 'rope'],
    defaultW: 40,
    defaultH: 52,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'spring',
    label: 'Spring',
    category: 'Mechanics',
    keywords: ['spring', 'shm', 'oscillation', 'hooke', 'kx', 'coil', 'elastic'],
    defaultW: 96,
    defaultH: 24,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  {
    key: 'block_mass',
    label: 'Mass Block',
    category: 'Mechanics',
    keywords: ['block', 'mass', 'box', 'cube', 'fbd', 'nlm', 'friction', 'm'],
    defaultW: 48,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'pendulum',
    label: 'Pendulum',
    category: 'Mechanics',
    keywords: ['pendulum', 'bob', 'shm', 'circular', 'string', 'oscillation'],
    defaultW: 52,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'ground_hatch',
    label: 'Ground / Wall',
    category: 'Mechanics',
    keywords: ['ground', 'floor', 'wall', 'surface', 'support', 'fixed', 'hatch', 'base'],
    defaultW: 144,
    defaultH: 18,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },

  // Optics & Electricity
  {
    key: 'concave_mirror',
    label: 'Concave Mirror',
    category: 'Optics & EM',
    keywords: ['concave', 'mirror', 'optics', 'ray', 'spherical mirror', 'focus'],
    defaultW: 28,
    defaultH: 88,
    defaultFill: 'none',
    defaultColor: 'sky',
    supportsFill: false,
  },
  {
    key: 'convex_mirror',
    label: 'Convex Mirror',
    category: 'Optics & EM',
    keywords: ['convex', 'mirror', 'optics', 'ray', 'diverging mirror'],
    defaultW: 28,
    defaultH: 88,
    defaultFill: 'none',
    defaultColor: 'sky',
    supportsFill: false,
  },
  {
    key: 'convex_lens',
    label: 'Convex Lens',
    category: 'Optics & EM',
    keywords: ['convex', 'lens', 'converging', 'optics', 'refraction', 'ray'],
    defaultW: 26,
    defaultH: 92,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'concave_lens',
    label: 'Concave Lens',
    category: 'Optics & EM',
    keywords: ['concave', 'lens', 'diverging', 'optics', 'refraction', 'ray'],
    defaultW: 26,
    defaultH: 92,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'resistor',
    label: 'Resistor',
    category: 'Optics & EM',
    keywords: ['resistor', 'resistance', 'circuit', 'current', 'ohm', 'r', 'electricity'],
    defaultW: 84,
    defaultH: 24,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'capacitor',
    label: 'Capacitor',
    category: 'Optics & EM',
    keywords: ['capacitor', 'capacitance', 'plates', 'circuit', 'electrostatics', 'c'],
    defaultW: 72,
    defaultH: 40,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'battery',
    label: 'Battery / Cell',
    category: 'Optics & EM',
    keywords: ['battery', 'cell', 'emf', 'voltage', 'circuit', 'current', 'power'],
    defaultW: 72,
    defaultH: 44,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'inductor',
    label: 'Inductor / Coil',
    category: 'Optics & EM',
    keywords: ['inductor', 'coil', 'solenoid', 'emi', 'ac', 'inductance', 'l'],
    defaultW: 88,
    defaultH: 24,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  {
    key: 'charge_pos',
    label: 'Positive Charge (+)',
    category: 'Optics & EM',
    keywords: ['charge', 'positive', '+q', 'proton', 'electrostatics', 'field', 'plus'],
    defaultW: 26,
    defaultH: 26,
    defaultFill: 'tint',
    defaultColor: 'rose',
    supportsFill: true,
  },
  {
    key: 'charge_neg',
    label: 'Negative Charge (−)',
    category: 'Optics & EM',
    keywords: ['charge', 'negative', '-q', 'electron', 'electrostatics', 'field', 'minus'],
    defaultW: 26,
    defaultH: 26,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },

  // Maths & Geometry
  {
    key: 'circle',
    label: 'Circle',
    category: 'Maths',
    keywords: ['circle', 'radius', 'geometry', 'locus', 'round', 'chord'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'concentric',
    label: 'Concentric Circles',
    category: 'Maths',
    keywords: ['concentric', 'circles', 'annulus', 'shell', 'thick', 'inner', 'outer', 'cavity'],
    defaultW: 88,
    defaultH: 88,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'tangent_circle',
    label: 'Circle + Tangent',
    category: 'Maths',
    keywords: ['tangent', 'dct', 'tct', 'chord', 'circle', 'normal', 'geometry'],
    defaultW: 108,
    defaultH: 76,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'axes_xy',
    label: 'X-Y Axes',
    category: 'Maths',
    keywords: ['axes', 'axis', 'xy', 'coordinate', 'graph', 'cartesian', 'plane', 'origin'],
    defaultW: 132,
    defaultH: 96,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'parabola',
    label: 'Parabola',
    category: 'Maths',
    keywords: ['parabola', 'conic', 'projectile', 'quadratic', 'curve', 'y2=4ax'],
    defaultW: 96,
    defaultH: 72,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  {
    key: 'ellipse',
    label: 'Ellipse',
    category: 'Maths',
    keywords: ['ellipse', 'oval', 'conic', 'orbit', 'kepler', 'major', 'minor'],
    defaultW: 108,
    defaultH: 64,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'right_angle',
    label: 'Right Angle (90°)',
    category: 'Maths',
    keywords: ['right angle', 'perpendicular', '90', 'normal', 'square corner', 'orthogonal'],
    defaultW: 20,
    defaultH: 20,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'angle_arc',
    label: 'Angle Arc (θ)',
    category: 'Maths',
    keywords: ['angle', 'arc', 'theta', 'sector', 'radian', 'degree'],
    defaultW: 32,
    defaultH: 32,
    defaultFill: 'none',
    defaultColor: 'amber',
    supportsFill: false,
  },

  // Chemistry
  {
    key: 'benzene',
    label: 'Benzene Ring',
    category: 'Chemistry',
    keywords: ['benzene', 'aromatic', 'hexagon', 'organic', 'ring', 'c6h6', 'phenyl'],
    defaultW: 68,
    defaultH: 76,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'cyclohexane',
    label: 'Cyclohexane Ring',
    category: 'Chemistry',
    keywords: ['cyclohexane', 'hexagon', 'organic', 'ring', 'cyclic', 'alkane'],
    defaultW: 68,
    defaultH: 76,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'orbital_p',
    label: 'p-Orbital',
    category: 'Chemistry',
    keywords: ['orbital', 'p orbital', 'lobe', 'atomic', 'bonding', 'hybridisation', 'pi'],
    defaultW: 32,
    defaultH: 76,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'energy_curve',
    label: 'Energy Profile',
    category: 'Chemistry',
    keywords: ['energy', 'activation', 'reaction', 'kinetics', 'thermodynamics', 'potential', 'curve'],
    defaultW: 120,
    defaultH: 72,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },

  // Basics
  {
    key: 'rect',
    label: 'Rectangle',
    category: 'Basics',
    keywords: ['rectangle', 'rect', 'box', 'square', 'frame', 'shape'],
    defaultW: 84,
    defaultH: 52,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'triangle',
    label: 'Triangle',
    category: 'Basics',
    keywords: ['triangle', 'pyramid', 'prism', 'polygon', 'shape', 'geometry'],
    defaultW: 84,
    defaultH: 68,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
];

const STAMP_MAP = new Map<StampKey, StampDefinition>(
  JEE_STAMPS.map((s) => [s.key, s]),
);

export function getStampDefinition(key: StampKey): StampDefinition | undefined {
  return STAMP_MAP.get(key);
}

export function searchJeeStamps(
  query: string,
  category: StampCategory = 'All',
): StampDefinition[] {
  const q = query.trim().toLowerCase();
  const pool =
    category === 'All'
      ? JEE_STAMPS
      : JEE_STAMPS.filter((s) => s.category === category);
  if (!q) return pool;
  const terms = q.split(/\s+/).filter(Boolean);
  return pool.filter((s) => {
    const haystack = `${s.label} ${s.category} ${s.keywords.join(' ')}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export const QUICK_LABEL_TOKENS = [
  'COM',
  'R',
  'R/2',
  '3R/8',
  '2R/π',
  'h/4',
  'M',
  'm',
  'θ',
  'ω',
  'α',
  'μ',
  'π',
  'g',
  'N',
  'T',
  'F',
  'v',
  '+q',
  '−q',
  'E',
  'B',
  'O',
  '90°',
  'Δ',
];

export function makeElementId(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function snapCoord(value: number, enabled: boolean, step = DIAGRAM_SNAP_STEP): number {
  if (!enabled) return Math.round(value);
  return Math.round(value / step) * step;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function createEmptyDiagramDoc(): DiagramDoc {
  return {
    v: 1,
    w: DIAGRAM_WIDTH,
    h: DIAGRAM_HEIGHT,
    els: [],
  };
}

/**
 * Perpendicular distance point-to-segment for lightweight freehand simplification.
 */
function perpDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function rdpIndices(
  pts: Array<[number, number]>,
  epsilon: number,
  start: number,
  end: number,
  keep: Set<number>,
): void {
  if (end <= start + 1) return;
  let maxDist = -1;
  let maxIdx = -1;
  for (let i = start + 1; i < end; i++) {
    const dist = perpDistance(
      pts[i][0],
      pts[i][1],
      pts[start][0],
      pts[start][1],
      pts[end][0],
      pts[end][1],
    );
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }
  if (maxDist > epsilon && maxIdx !== -1) {
    keep.add(maxIdx);
    rdpIndices(pts, epsilon, start, maxIdx, keep);
    rdpIndices(pts, epsilon, maxIdx, end, keep);
  }
}

export function simplifyFlatPoints(
  flat: number[],
  epsilon = 2.2,
  maxVertices = 42,
): number[] {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    pts.push([Math.round(flat[i]), Math.round(flat[i + 1])]);
  }
  if (pts.length <= 2) {
    return pts.flatMap(([x, y]) => [x, y]);
  }

  let currentEpsilon = epsilon;
  let out = pts;
  for (let pass = 0; pass < 4; pass++) {
    const keep = new Set<number>([0, out.length - 1]);
    rdpIndices(out, currentEpsilon, 0, out.length - 1, keep);
    const next = out.filter((_, idx) => keep.has(idx));
    out = next;
    if (out.length <= maxVertices) break;
    currentEpsilon *= 1.6;
  }

  if (out.length > maxVertices) {
    const stride = Math.ceil(out.length / maxVertices);
    const down: Array<[number, number]> = [];
    for (let i = 0; i < out.length; i += stride) down.push(out[i]);
    const last = out[out.length - 1];
    if (down[down.length - 1] !== last) down.push(last);
    out = down;
  }

  return out.flatMap(([x, y]) => [Math.round(x), Math.round(y)]);
}

export function simplifyDiagramDoc(doc: DiagramDoc): DiagramDoc {
  return {
    ...doc,
    els: doc.els.map((el) => {
      if (el.t !== 'p') return el;
      return {
        ...el,
        p: simplifyFlatPoints(el.p, 3.8, 22),
      };
    }),
  };
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function utf8Bytes(str: string): number {
  if (!str) return 0;
  if (utf8Encoder) return utf8Encoder.encode(str).length;
  return str.length * 2;
}

/**
 * Strips editor-only IDs and default values so stored JSON stays ultra-compact.
 */
export function serializeDiagram(doc: DiagramDoc): string {
  const compactEls = doc.els.slice(0, MAX_DIAGRAM_ELEMENTS).map((el) => {
    if (el.t === 's') {
      const out: Record<string, unknown> = {
        t: 's',
        k: el.k,
        x: Math.round(el.x),
        y: Math.round(el.y),
        w: Math.max(8, Math.round(el.w)),
        h: Math.max(8, Math.round(el.h)),
      };
      if (Math.round(el.r) !== 0) out.r = Math.round(el.r) % 360;
      if (el.c !== 'ink') out.c = el.c;
      if (el.f !== 'none') out.f = el.f;
      if (el.d === 1) out.d = 1;
      return out;
    }
    if (el.t === 'l') {
      const out: Record<string, unknown> = {
        t: 'l',
        x1: Math.round(el.x1),
        y1: Math.round(el.y1),
        x2: Math.round(el.x2),
        y2: Math.round(el.y2),
      };
      if (el.a !== 0) out.a = el.a;
      if (el.d === 1) out.d = 1;
      if (el.c !== 'ink') out.c = el.c;
      return out;
    }
    if (el.t === 'p') {
      const out: Record<string, unknown> = {
        t: 'p',
        p: el.p.slice(0, MAX_PATH_POINTS).map((n) => Math.round(n)),
      };
      if (el.c !== 'ink') out.c = el.c;
      if (el.d === 1) out.d = 1;
      return out;
    }
    const out: Record<string, unknown> = {
      t: 'x',
      x: Math.round(el.x),
      y: Math.round(el.y),
      s: el.s.slice(0, 48),
    };
    if (el.sz !== 12) out.sz = clamp(Math.round(el.sz), 8, 28);
    if (el.c !== 'ink') out.c = el.c;
    return out;
  });

  if (compactEls.length === 0) return '';
  return JSON.stringify({ v: 1, w: DIAGRAM_WIDTH, h: DIAGRAM_HEIGHT, els: compactEls });
}

export function getDiagramByteSize(doc: DiagramDoc): number {
  const serialized = serializeDiagram(doc);
  return utf8Bytes(serialized);
}

const VALID_COLORS = new Set<string>(DIAGRAM_COLORS.map((d) => d.id));
const VALID_FILLS = new Set<string>(['none', 'tint', 'hatch']);

function safeColor(val: unknown): DiagramColor {
  return typeof val === 'string' && VALID_COLORS.has(val)
    ? (val as DiagramColor)
    : 'ink';
}

function safeFill(val: unknown): DiagramFill {
  return typeof val === 'string' && VALID_FILLS.has(val)
    ? (val as DiagramFill)
    : 'none';
}

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return clamp(Math.round(n), min, max);
}

export function parseDiagram(raw?: string | null): DiagramDoc | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || utf8Bytes(trimmed) > MAX_DIAGRAM_BYTES) return null;

  try {
    const parsed = JSON.parse(trimmed) as {
      v?: unknown;
      w?: unknown;
      h?: unknown;
      els?: unknown;
    };
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.els)) return null;

    const w = safeNum(parsed.w, DIAGRAM_WIDTH, 120, 800);
    const h = safeNum(parsed.h, DIAGRAM_HEIGHT, 80, 500);
    const els: DiagramElement[] = [];

    for (const rawEl of parsed.els.slice(0, MAX_DIAGRAM_ELEMENTS)) {
      if (!rawEl || typeof rawEl !== 'object') continue;
      const el = rawEl as Record<string, unknown>;

      if (el.t === 's' && typeof el.k === 'string' && STAMP_MAP.has(el.k as StampKey)) {
        els.push({
          id: makeElementId(),
          t: 's',
          k: el.k as StampKey,
          x: safeNum(el.x, w / 2, -w, w * 2),
          y: safeNum(el.y, h / 2, -h, h * 2),
          w: safeNum(el.w, 60, 8, w * 2),
          h: safeNum(el.h, 60, 8, h * 2),
          r: safeNum(el.r, 0, -360, 360),
          c: safeColor(el.c),
          f: safeFill(el.f),
          d: el.d === 1 ? 1 : 0,
        });
      } else if (el.t === 'l') {
        els.push({
          id: makeElementId(),
          t: 'l',
          x1: safeNum(el.x1, 40, -w, w * 2),
          y1: safeNum(el.y1, h / 2, -h, h * 2),
          x2: safeNum(el.x2, 160, -w, w * 2),
          y2: safeNum(el.y2, h / 2, -h, h * 2),
          a: el.a === 1 ? 1 : el.a === 2 ? 2 : 0,
          d: el.d === 1 ? 1 : 0,
          c: safeColor(el.c),
        });
      } else if (el.t === 'p' && Array.isArray(el.p)) {
        const pts: number[] = [];
        for (let i = 0; i + 1 < Math.min(el.p.length, MAX_PATH_POINTS); i += 2) {
          pts.push(safeNum(el.p[i], 0, -w, w * 2));
          pts.push(safeNum(el.p[i + 1], 0, -h, h * 2));
        }
        if (pts.length >= 4) {
          els.push({
            id: makeElementId(),
            t: 'p',
            p: pts,
            c: safeColor(el.c),
            d: el.d === 1 ? 1 : 0,
          });
        }
      } else if (el.t === 'x' && typeof el.s === 'string' && el.s.trim()) {
        els.push({
          id: makeElementId(),
          t: 'x',
          x: safeNum(el.x, w / 2, -w, w * 2),
          y: safeNum(el.y, h / 2, -h, h * 2),
          s: el.s.slice(0, 48),
          sz: safeNum(el.sz, 12, 8, 28),
          c: safeColor(el.c),
        });
      }
    }

    return { v: 1, w, h, els };
  } catch {
    return null;
  }
}

export function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}
