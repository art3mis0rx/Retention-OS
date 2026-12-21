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
  | '3D Solids'
  | 'Mechanics'
  | 'Optics & EM'
  | 'Waves & Thermo'
  | 'Maths'
  | 'Chemistry'
  | 'Basics';

export type StampKey =
  // 3D Solids (new + existing 3D)
  | 'hollow_sphere'
  | 'solid_sphere'
  | 'hollow_hemi'
  | 'solid_hemi'
  | 'cylinder'
  | 'solid_cone'
  | 'cube_3d'
  | 'cuboid_3d'
  | 'hollow_cylinder'
  | 'hollow_cone'
  | 'frustum_cone'
  | 'square_pyramid'
  | 'tetrahedron_3d'
  | 'triangular_prism_3d'
  | 'torus_3d'
  | 'ellipsoid_3d'
  | 'sphere_cavity'
  | 'octahedron_3d'
  // Mechanics & Fluids
  | 'disc_wheel'
  | 'ring_annulus'
  | 'rod_bar'
  | 'com_dot'
  | 'wedge_incline'
  | 'pulley'
  | 'spring'
  | 'block_mass'
  | 'pendulum'
  | 'ground_hatch'
  | 'semicircle_plate'
  | 'semicircle_wire'
  | 'quarter_circle'
  | 'hinge_pin'
  | 'roller_support'
  | 'double_pulley'
  | 'dashpot'
  | 'beaker_fluid'
  | 'piston_cylinder'
  | 'utube_manometer'
  | 'venturi_pipe'
  | 'projectile_arc'
  // Optics, EM & Modern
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
  | 'optics_prism'
  | 'glass_slab'
  | 'double_slit'
  | 'single_slit'
  | 'solenoid_3d'
  | 'toroid_3d'
  | 'switch_key'
  | 'diode'
  | 'ammeter'
  | 'voltmeter'
  | 'galvanometer'
  | 'bulb_lamp'
  | 'earth_ground'
  | 'bfield_in'
  | 'bfield_out'
  | 'bar_magnet'
  // Waves & Thermo
  | 'sine_wave'
  | 'standing_wave'
  | 'organ_pipe_closed'
  | 'organ_pipe_open'
  | 'pv_cycle'
  | 'heat_engine'
  // Maths & Geometry
  | 'circle'
  | 'concentric'
  | 'axes_xy'
  | 'parabola'
  | 'ellipse'
  | 'right_angle'
  | 'angle_arc'
  | 'tangent_circle'
  | 'hyperbola'
  | 'rect_hyperbola'
  | 'axes_3d'
  | 'plane_3d'
  | 'sector_2d'
  | 'parallelogram'
  | 'trapezium'
  | 'rhombus'
  | 'venn_2'
  | 'venn_3'
  | 'number_line'
  | 'area_under_curve'
  // Chemistry
  | 'benzene'
  | 'cyclohexane'
  | 'orbital_p'
  | 'energy_curve'
  | 'chair_cyclohexane'
  | 'boat_cyclohexane'
  | 'newman_proj'
  | 'fischer_cross'
  | 'tetrahedral_chem'
  | 'trig_bipyramid'
  | 'octahedral_chem'
  | 'orbital_d'
  | 'unit_cell_bcc'
  | 'galvanic_cell'
  // Basics
  | 'rect'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon';

export type DiagramStrokeStyle = 0 | 1 | 2; // 0: solid, 1: dashed, 2: dotted

export type StampClip = [number, number, number]; // local half-plane: keeps nx*lx + ny*ly <= d

export interface StampErase {
  p: number[]; // local-space flattened [lx0, ly0, ...] relative to stamp center & unrotated
  sz: number; // diameter in local SVG units (4..40)
  sh?: EraseShield; // optional local-space ruler shield [lcx, lcy, hw, hh, ldeg]
}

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
  d: DiagramStrokeStyle;
  cp?: StampClip[]; // local-space straight half-plane cuts (move/rotate with stamp)
  er?: StampErase[]; // local-space freehand eraser cutouts (move/rotate with stamp)
}

export interface LineElement {
  id: string;
  t: 'l';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  a: 0 | 1 | 2; // 0: line, 1: arrow end, 2: double arrow (dimension)
  d: DiagramStrokeStyle;
  c: DiagramColor;
}

export interface PathElement {
  id: string;
  t: 'p';
  p: number[]; // flattened [x0, y0, x1, y1, ...]
  c: DiagramColor;
  d: DiagramStrokeStyle;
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

export type EraseShield = [number, number, number, number, number]; // [cx, cy, halfW, halfH, angleDeg]

export interface EraseElement {
  id: string;
  t: 'e';
  p: number[]; // flattened [x0, y0, x1, y1, ...]
  sz: number; // eraser diameter in SVG units (4..40)
  sh?: EraseShield; // optional ruler shield protecting shapes underneath
}

export type DiagramElement =
  | StampElement
  | LineElement
  | PathElement
  | TextElement
  | EraseElement;

export const MIN_DIAGRAM_VIEW_HEIGHT = 80;
export const DEFAULT_DIAGRAM_VIEW_HEIGHT = 124;
export const MAX_DIAGRAM_VIEW_HEIGHT = 360;

export interface DiagramDoc {
  v: 1;
  w: number;
  h: number;
  vh?: number; // optional inline preview box height in px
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
  '3D Solids',
  'Mechanics',
  'Optics & EM',
  'Waves & Thermo',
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
  // --- 3D Solids (12 new) ---
  {
    key: 'cube_3d',
    label: 'Cube (3D)',
    category: '3D Solids',
    keywords: ['cube', '3d', 'box', 'gauss', 'flux', 'solid state', 'lattice', 'hexahedron', 'geometry'],
    defaultW: 80,
    defaultH: 80,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'cuboid_3d',
    label: 'Cuboid (3D)',
    category: '3D Solids',
    keywords: ['cuboid', 'rectangular box', '3d', 'block', 'prism', 'brick', 'volume'],
    defaultW: 96,
    defaultH: 68,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'hollow_cylinder',
    label: 'Hollow Cylinder (3D)',
    category: '3D Solids',
    keywords: ['hollow', 'cylinder', 'pipe', 'shell', 'tube', '3d', 'annular', 'moment of inertia'],
    defaultW: 68,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'hollow_cone',
    label: 'Hollow Cone (3D)',
    category: '3D Solids',
    keywords: ['hollow', 'cone', 'shell', '3d', 'com', 'h/3', 'moment of inertia'],
    defaultW: 78,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'frustum_cone',
    label: 'Frustum of Cone (3D)',
    category: '3D Solids',
    keywords: ['frustum', 'truncated', 'cone', 'bucket', '3d', 'mensuration', 'resistance'],
    defaultW: 84,
    defaultH: 76,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'square_pyramid',
    label: 'Square Pyramid (3D)',
    category: '3D Solids',
    keywords: ['pyramid', 'square pyramid', '3d', 'apex', 'base', 'flux', 'solid geometry'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'tetrahedron_3d',
    label: 'Tetrahedron (3D)',
    category: '3D Solids',
    keywords: ['tetrahedron', 'triangular pyramid', '3d', 'vectors', 'volume', 'sp3', 'ch4'],
    defaultW: 82,
    defaultH: 80,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'triangular_prism_3d',
    label: 'Triangular Prism (3D)',
    category: '3D Solids',
    keywords: ['triangular prism', 'prism', '3d', 'wedge', 'optics', 'solid geometry'],
    defaultW: 92,
    defaultH: 72,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'torus_3d',
    label: 'Torus / Ring (3D)',
    category: '3D Solids',
    keywords: ['torus', 'ring', 'doughnut', 'donut', '3d', 'toroid', 'pappus'],
    defaultW: 92,
    defaultH: 58,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'ellipsoid_3d',
    label: 'Ellipsoid (3D)',
    category: '3D Solids',
    keywords: ['ellipsoid', 'spheroid', 'oval', '3d', 'surface', 'gravitation'],
    defaultW: 96,
    defaultH: 60,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'sphere_cavity',
    label: 'Sphere with Cavity (3D)',
    category: '3D Solids',
    keywords: ['cavity', 'sphere', 'hollow inside', 'gravitation', 'electrostatics', 'negative mass', 'com', '3d'],
    defaultW: 86,
    defaultH: 86,
    defaultFill: 'hatch',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'octahedron_3d',
    label: 'Octahedron (3D)',
    category: '3D Solids',
    keywords: ['octahedron', 'bipyramid', '3d', 'solid', 'geometry', 'crystal'],
    defaultW: 78,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  // --- Mechanics & Fluids (12 new) ---
  {
    key: 'semicircle_plate',
    label: 'Semicircular Plate',
    category: 'Mechanics',
    keywords: ['semicircle', 'semicircular', 'plate', 'disc', 'com', '4r/3pi', 'centre of mass'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'hatch',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'semicircle_wire',
    label: 'Semicircular Arc / Wire',
    category: 'Mechanics',
    keywords: ['semicircle', 'arc', 'wire', 'ring', 'com', '2r/pi', 'electrostatics', 'field'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'quarter_circle',
    label: 'Quarter Circle',
    category: 'Mechanics',
    keywords: ['quarter', 'circle', 'quadrant', 'arc', 'com', 'sector', 'plate'],
    defaultW: 68,
    defaultH: 68,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'hinge_pin',
    label: 'Hinge / Pivot',
    category: 'Mechanics',
    keywords: ['hinge', 'pivot', 'pin', 'support', 'torque', 'rotational', 'equilibrium'],
    defaultW: 40,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'roller_support',
    label: 'Roller Support',
    category: 'Mechanics',
    keywords: ['roller', 'support', 'beam', 'normal', 'reaction', 'wheel'],
    defaultW: 44,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'double_pulley',
    label: 'Atwood / Double Pulley',
    category: 'Mechanics',
    keywords: ['atwood', 'double pulley', 'pulley', 'blocks', 'tension', 'nlm', 'acceleration'],
    defaultW: 64,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'dashpot',
    label: 'Damper / Dashpot',
    category: 'Mechanics',
    keywords: ['damper', 'dashpot', 'damped', 'shm', 'oscillation', 'friction', 'piston'],
    defaultW: 84,
    defaultH: 28,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'beaker_fluid',
    label: 'Fluid Beaker / Tank',
    category: 'Mechanics',
    keywords: ['beaker', 'tank', 'fluid', 'liquid', 'water', 'buoyancy', 'archimedes', 'pressure', 'vessel'],
    defaultW: 76,
    defaultH: 84,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'piston_cylinder',
    label: 'Piston-Cylinder',
    category: 'Mechanics',
    keywords: ['piston', 'cylinder', 'gas', 'thermo', 'thermodynamics', 'pressure', 'work', 'fluid'],
    defaultW: 68,
    defaultH: 88,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'utube_manometer',
    label: 'U-Tube Manometer',
    category: 'Mechanics',
    keywords: ['u-tube', 'utube', 'manometer', 'mercury', 'pressure', 'rho g h', 'fluid'],
    defaultW: 78,
    defaultH: 84,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'venturi_pipe',
    label: 'Venturi / Flow Pipe',
    category: 'Mechanics',
    keywords: ['venturi', 'pipe', 'bernoulli', 'continuity', 'flow', 'fluid', 'nozzle'],
    defaultW: 120,
    defaultH: 52,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'projectile_arc',
    label: 'Projectile Path',
    category: 'Mechanics',
    keywords: ['projectile', 'trajectory', 'parabola', 'range', 'launch', 'kinematics', 'motion'],
    defaultW: 124,
    defaultH: 64,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  // --- Optics, EM & Modern (16 new) ---
  {
    key: 'optics_prism',
    label: 'Optics Prism (2D)',
    category: 'Optics & EM',
    keywords: ['prism', 'refraction', 'dispersion', 'deviation', 'optics', 'snell', 'tir'],
    defaultW: 84,
    defaultH: 72,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'glass_slab',
    label: 'Glass Slab',
    category: 'Optics & EM',
    keywords: ['slab', 'glass', 'refraction', 'lateral shift', 'optics', 'medium', 'snell'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'double_slit',
    label: 'Double Slit (YDSE)',
    category: 'Optics & EM',
    keywords: ['ydse', 'double slit', 'interference', 'wave optics', 'young', 'fringes'],
    defaultW: 28,
    defaultH: 96,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'single_slit',
    label: 'Single Slit (Diffraction)',
    category: 'Optics & EM',
    keywords: ['single slit', 'diffraction', 'aperture', 'wave optics', 'barrier'],
    defaultW: 24,
    defaultH: 92,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'solenoid_3d',
    label: 'Solenoid (3D)',
    category: 'Optics & EM',
    keywords: ['solenoid', 'coil', 'magnetic field', 'mu0 n i', '3d', 'inductor', 'helix'],
    defaultW: 112,
    defaultH: 48,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'toroid_3d',
    label: 'Toroid (3D Coil)',
    category: 'Optics & EM',
    keywords: ['toroid', 'coil', 'ampere', 'magnetic field', '3d', 'ring coil'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'switch_key',
    label: 'Switch / Key',
    category: 'Optics & EM',
    keywords: ['switch', 'key', 'circuit', 'open', 'closed', 'rc', 'lr'],
    defaultW: 64,
    defaultH: 26,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'diode',
    label: 'PN Diode',
    category: 'Optics & EM',
    keywords: ['diode', 'pn junction', 'semiconductor', 'rectifier', 'bias', 'modern physics'],
    defaultW: 72,
    defaultH: 32,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'ammeter',
    label: 'Ammeter (A)',
    category: 'Optics & EM',
    keywords: ['ammeter', 'current', 'meter', 'circuit', 'instrument', 'a'],
    defaultW: 68,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'teal',
    supportsFill: true,
  },
  {
    key: 'voltmeter',
    label: 'Voltmeter (V)',
    category: 'Optics & EM',
    keywords: ['voltmeter', 'voltage', 'potential', 'meter', 'circuit', 'v'],
    defaultW: 68,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'amber',
    supportsFill: true,
  },
  {
    key: 'galvanometer',
    label: 'Galvanometer (G)',
    category: 'Optics & EM',
    keywords: ['galvanometer', 'bridge', 'wheatstone', 'meter bridge', 'g', 'circuit'],
    defaultW: 68,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'bulb_lamp',
    label: 'Bulb / Lamp',
    category: 'Optics & EM',
    keywords: ['bulb', 'lamp', 'light', 'circuit', 'brightness', 'power'],
    defaultW: 64,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'amber',
    supportsFill: true,
  },
  {
    key: 'earth_ground',
    label: 'Earthing / Ground',
    category: 'Optics & EM',
    keywords: ['earth', 'earthing', 'ground', 'gnd', 'zero potential', 'electrostatics', 'circuit'],
    defaultW: 36,
    defaultH: 38,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'bfield_in',
    label: 'B-Field Into Page (×)',
    category: 'Optics & EM',
    keywords: ['magnetic', 'b field', 'cross', 'into', 'page', 'x', 'lorentz', 'emi'],
    defaultW: 26,
    defaultH: 26,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'bfield_out',
    label: 'B-Field Out of Page (•)',
    category: 'Optics & EM',
    keywords: ['magnetic', 'b field', 'dot', 'out', 'page', 'lorentz', 'emi'],
    defaultW: 26,
    defaultH: 26,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'bar_magnet',
    label: 'Bar Magnet (N–S)',
    category: 'Optics & EM',
    keywords: ['magnet', 'bar magnet', 'dipole', 'north', 'south', 'magnetism', 'field'],
    defaultW: 96,
    defaultH: 28,
    defaultFill: 'tint',
    defaultColor: 'rose',
    supportsFill: true,
  },
  // --- Waves & Thermo (6 new) ---
  {
    key: 'sine_wave',
    label: 'Sine / Transverse Wave',
    category: 'Waves & Thermo',
    keywords: ['sine', 'wave', 'transverse', 'wavelength', 'amplitude', 'shm', 'ac', 'oscillation'],
    defaultW: 120,
    defaultH: 52,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  {
    key: 'standing_wave',
    label: 'Standing Wave (Nodes)',
    category: 'Waves & Thermo',
    keywords: ['standing wave', 'stationary', 'nodes', 'antinodes', 'harmonic', 'string', 'sound'],
    defaultW: 120,
    defaultH: 48,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'organ_pipe_closed',
    label: 'Closed Organ Pipe',
    category: 'Waves & Thermo',
    keywords: ['organ pipe', 'closed', 'sound', 'resonance', 'fundamental', 'harmonics', 'waves'],
    defaultW: 108,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'organ_pipe_open',
    label: 'Open Organ Pipe',
    category: 'Waves & Thermo',
    keywords: ['organ pipe', 'open', 'sound', 'antinode', 'harmonics', 'waves'],
    defaultW: 108,
    defaultH: 36,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'pv_cycle',
    label: 'P–V Cycle (Carnot)',
    category: 'Waves & Thermo',
    keywords: ['pv', 'carnot', 'cycle', 'indicator', 'thermodynamics', 'work', 'isothermal', 'adiabatic'],
    defaultW: 112,
    defaultH: 80,
    defaultFill: 'tint',
    defaultColor: 'amber',
    supportsFill: true,
  },
  {
    key: 'heat_engine',
    label: 'Heat Engine',
    category: 'Waves & Thermo',
    keywords: ['heat engine', 'carnot', 'refrigerator', 'reservoir', 'th', 'tc', 'efficiency', 'thermo'],
    defaultW: 78,
    defaultH: 92,
    defaultFill: 'tint',
    defaultColor: 'rose',
    supportsFill: true,
  },
  // --- Maths & Geometry (12 new) ---
  {
    key: 'hyperbola',
    label: 'Hyperbola',
    category: 'Maths',
    keywords: ['hyperbola', 'conic', 'asymptote', 'curve', 'focus', 'eccentricity'],
    defaultW: 108,
    defaultH: 76,
    defaultFill: 'none',
    defaultColor: 'accent',
    supportsFill: false,
  },
  {
    key: 'rect_hyperbola',
    label: 'Rect. Hyperbola (xy=c²)',
    category: 'Maths',
    keywords: ['rectangular hyperbola', 'boyle', 'isothermal', 'xy=c', '1/x', 'curve', 'graph'],
    defaultW: 96,
    defaultH: 80,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'axes_3d',
    label: '3D Axes (X-Y-Z)',
    category: 'Maths',
    keywords: ['3d', 'axes', 'xyz', 'vector', 'coordinate', 'space', 'plane', 'orthogonal'],
    defaultW: 96,
    defaultH: 92,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'plane_3d',
    label: '3D Plane Sheet',
    category: 'Maths',
    keywords: ['plane', '3d', 'normal', 'sheet', 'gauss', 'flux', 'vector'],
    defaultW: 108,
    defaultH: 64,
    defaultFill: 'tint',
    defaultColor: 'sky',
    supportsFill: true,
  },
  {
    key: 'sector_2d',
    label: 'Circular Sector',
    category: 'Maths',
    keywords: ['sector', 'pie', 'arc', 'theta', 'area', 'circle', 'radius'],
    defaultW: 68,
    defaultH: 68,
    defaultFill: 'tint',
    defaultColor: 'amber',
    supportsFill: true,
  },
  {
    key: 'parallelogram',
    label: 'Parallelogram',
    category: 'Maths',
    keywords: ['parallelogram', 'vector', 'addition', 'cross product', 'area', 'quadrilateral'],
    defaultW: 104,
    defaultH: 56,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'trapezium',
    label: 'Trapezium',
    category: 'Maths',
    keywords: ['trapezium', 'trapezoid', 'area', 'quadrilateral', 'mensuration', 'graph'],
    defaultW: 104,
    defaultH: 56,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'rhombus',
    label: 'Rhombus',
    category: 'Maths',
    keywords: ['rhombus', 'diamond', 'diagonals', 'quadrilateral', 'geometry'],
    defaultW: 78,
    defaultH: 64,
    defaultFill: 'tint',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'venn_2',
    label: 'Venn (2 Sets)',
    category: 'Maths',
    keywords: ['venn', 'sets', 'probability', 'union', 'intersection', '2 sets'],
    defaultW: 100,
    defaultH: 64,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'venn_3',
    label: 'Venn (3 Sets)',
    category: 'Maths',
    keywords: ['venn', '3 sets', 'probability', 'inclusion', 'exclusion', 'sets'],
    defaultW: 92,
    defaultH: 84,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'number_line',
    label: 'Wavy Curve / Number Line',
    category: 'Maths',
    keywords: ['number line', 'wavy curve', 'inequality', 'sign scheme', 'roots', 'calculus'],
    defaultW: 132,
    defaultH: 48,
    defaultFill: 'none',
    defaultColor: 'teal',
    supportsFill: false,
  },
  {
    key: 'area_under_curve',
    label: 'Area Under Curve (∫)',
    category: 'Maths',
    keywords: ['area', 'integral', 'definite', 'calculus', 'curve', 'shaded', 'auc'],
    defaultW: 112,
    defaultH: 76,
    defaultFill: 'hatch',
    defaultColor: 'accent',
    supportsFill: true,
  },
  // --- Chemistry (10 new) ---
  {
    key: 'chair_cyclohexane',
    label: 'Chair Cyclohexane',
    category: 'Chemistry',
    keywords: ['chair', 'cyclohexane', 'conformation', 'axial', 'equatorial', 'organic', 'stereochemistry'],
    defaultW: 96,
    defaultH: 52,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'boat_cyclohexane',
    label: 'Boat Cyclohexane',
    category: 'Chemistry',
    keywords: ['boat', 'cyclohexane', 'conformation', 'organic', 'stereochemistry', 'flagpole'],
    defaultW: 92,
    defaultH: 48,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'newman_proj',
    label: 'Newman Projection',
    category: 'Chemistry',
    keywords: ['newman', 'projection', 'staggered', 'eclipsed', 'conformation', 'ethane', 'organic'],
    defaultW: 68,
    defaultH: 68,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'fischer_cross',
    label: 'Fischer Projection',
    category: 'Chemistry',
    keywords: ['fischer', 'chiral', 'optical', 'isomerism', 'r/s', 'enantiomer', 'organic'],
    defaultW: 52,
    defaultH: 72,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'tetrahedral_chem',
    label: 'Tetrahedral (Wedge–Dash)',
    category: 'Chemistry',
    keywords: ['tetrahedral', 'wedge', 'dash', 'sp3', '3d', 'chiral', 'vsepr', 'organic'],
    defaultW: 76,
    defaultH: 68,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'trig_bipyramid',
    label: 'Trigonal Bipyramidal',
    category: 'Chemistry',
    keywords: ['trigonal bipyramidal', 'tbp', 'pcl5', 'sp3d', 'vsepr', 'bonding', '3d'],
    defaultW: 72,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'octahedral_chem',
    label: 'Octahedral (SF₆)',
    category: 'Chemistry',
    keywords: ['octahedral', 'sf6', 'sp3d2', 'd2sp3', 'coordination', 'vsepr', 'bonding', '3d'],
    defaultW: 78,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'orbital_d',
    label: 'd-Orbital (Cloverleaf)',
    category: 'Chemistry',
    keywords: ['d orbital', 'cloverleaf', 'cft', 'crystal field', 'atomic', 'bonding', 'lobe'],
    defaultW: 68,
    defaultH: 68,
    defaultFill: 'tint',
    defaultColor: 'accent',
    supportsFill: true,
  },
  {
    key: 'unit_cell_bcc',
    label: 'BCC Unit Cell (3D)',
    category: 'Chemistry',
    keywords: ['bcc', 'unit cell', 'solid state', 'crystal', 'lattice', 'cube', '3d', 'body centered'],
    defaultW: 84,
    defaultH: 84,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: false,
  },
  {
    key: 'galvanic_cell',
    label: 'Galvanic Cell (Salt Bridge)',
    category: 'Chemistry',
    keywords: ['galvanic', 'daniell', 'electrochemistry', 'salt bridge', 'anode', 'cathode', 'cell'],
    defaultW: 120,
    defaultH: 80,
    defaultFill: 'tint',
    defaultColor: 'teal',
    supportsFill: true,
  },
  // --- Basics (3 new) ---
  {
    key: 'diamond',
    label: 'Diamond',
    category: 'Basics',
    keywords: ['diamond', 'rhombus', 'shape', 'kite', 'geometry'],
    defaultW: 68,
    defaultH: 68,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'pentagon',
    label: 'Pentagon',
    category: 'Basics',
    keywords: ['pentagon', '5', 'polygon', 'regular', 'shape', 'geometry'],
    defaultW: 72,
    defaultH: 68,
    defaultFill: 'none',
    defaultColor: 'ink',
    supportsFill: true,
  },
  {
    key: 'hexagon',
    label: 'Hexagon',
    category: 'Basics',
    keywords: ['hexagon', '6', 'polygon', 'regular', 'shape', 'geometry'],
    defaultW: 72,
    defaultH: 72,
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

const SHARED_3D_SOLIDS_KEYS = new Set<StampKey>([
  'hollow_sphere',
  'solid_sphere',
  'hollow_hemi',
  'solid_hemi',
  'cylinder',
  'solid_cone',
]);

export function searchJeeStamps(
  query: string,
  category: StampCategory = 'All',
): StampDefinition[] {
  const q = query.trim().toLowerCase();
  const pool =
    category === 'All'
      ? JEE_STAMPS
      : category === '3D Solids'
        ? JEE_STAMPS.filter((s) => s.category === '3D Solids' || SHARED_3D_SOLIDS_KEYS.has(s.key))
        : JEE_STAMPS.filter((s) => s.category === category);
  if (!q) return pool;
  const terms = q.split(/\s+/).filter(Boolean);
  return pool.filter((s) => {
    const haystack = `${s.label} ${s.category} ${s.keywords.join(' ')}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export const MAX_LABEL_LENGTH = 96;

export function isLatexDiagramLabel(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return /\\[a-zA-Z]{2,}|[_^]\{[^}]+\}|[_^][0-9a-zA-Z+-]+|\$|\\\(|\\\[/.test(trimmed);
}

export const QUICK_LATEX_SNIPPETS: { label: string; insert: string }[] = [
  { label: 'a/b', insert: '\\frac{}{}' },
  { label: '√x', insert: '\\sqrt{}' },
  { label: 'x²', insert: '^{2}' },
  { label: 'x₁', insert: '_{}' },
  { label: 'v⃗', insert: '\\vec{F}' },
  { label: 'π', insert: '\\pi' },
  { label: 'θ', insert: '\\theta' },
  { label: 'ω', insert: '\\omega' },
  { label: 'Δ', insert: '\\Delta' },
  { label: '∫', insert: '\\int' },
];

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

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function isPointCoveredByShield(px: number, py: number, sh: EraseShield): boolean {
  const [cx, cy, hw, hh, deg] = sh;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - cx;
  const dy = py - cy;
  const u = dx * cos + dy * sin;
  const v = -dx * sin + dy * cos;
  // Slightly expand the shield margin (+0.8px) so protected edges never falsely count as erased
  return Math.abs(u) <= hw + 0.8 && Math.abs(v) <= hh + 0.8;
}

function isPointErasedBy(px: number, py: number, erasers: EraseElement[]): boolean {
  for (const er of erasers) {
    if (er.sh && isPointCoveredByShield(px, py, er.sh)) continue;
    const radius = er.sz / 2 - 0.6;
    if (radius <= 0) continue;
    for (let i = 0; i + 1 < er.p.length; i += 2) {
      const x1 = er.p[i];
      const y1 = er.p[i + 1];
      const x2 = i + 3 < er.p.length ? er.p[i + 2] : x1;
      const y2 = i + 3 < er.p.length ? er.p[i + 3] : y1;
      if (distToSegment(px, py, x1, y1, x2, y2) <= radius) {
        return true;
      }
    }
  }
  return false;
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

function getElementBounds(el: DiagramElement): Bounds {
  if (el.t === 's') {
    const rad = ((el.r || 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(rad));
    const s = Math.abs(Math.sin(rad));
    const halfW = (el.w * c + el.h * s) / 2 + 4;
    const halfH = (el.w * s + el.h * c) / 2 + 4;
    return { minX: el.x - halfW, minY: el.y - halfH, maxX: el.x + halfW, maxY: el.y + halfH };
  }
  if (el.t === 'l') {
    const pad = el.a !== 0 ? 10 : 4;
    return {
      minX: Math.min(el.x1, el.x2) - pad,
      minY: Math.min(el.y1, el.y2) - pad,
      maxX: Math.max(el.x1, el.x2) + pad,
      maxY: Math.max(el.y1, el.y2) + pad,
    };
  }
  if (el.t === 'p' || el.t === 'e') {
    const pad = el.t === 'e' ? el.sz / 2 + 2 : 4;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i + 1 < el.p.length; i += 2) {
      if (el.p[i] < minX) minX = el.p[i];
      if (el.p[i] > maxX) maxX = el.p[i];
      if (el.p[i + 1] < minY) minY = el.p[i + 1];
      if (el.p[i + 1] > maxY) maxY = el.p[i + 1];
    }
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }
  const halfW = Math.max(18, el.s.length * el.sz * 0.45);
  const halfH = Math.max(12, el.sz * 1.15);
  return { minX: el.x - halfW, minY: el.y - halfH, maxX: el.x + halfW, maxY: el.y + halfH };
}

const CIRCULAR_STAMPS = new Set<StampKey>([
  'hollow_sphere',
  'solid_sphere',
  'sphere_cavity',
  'disc_wheel',
  'ring_annulus',
  'circle',
  'concentric',
  'charge_pos',
  'charge_neg',
  'com_dot',
  'ammeter',
  'voltmeter',
  'galvanometer',
  'bulb_lamp',
  'bfield_in',
  'bfield_out',
  'newman_proj',
  'toroid_3d',
]);

function getElementSamplePoints(el: Exclude<DiagramElement, EraseElement>): Array<[number, number]> {
  const pts: Array<[number, number]> = [];

  if (el.t === 'l') {
    const len = Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
    const steps = Math.max(8, Math.ceil(len / 4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push([el.x1 + (el.x2 - el.x1) * t, el.y1 + (el.y2 - el.y1) * t]);
    }
    return pts;
  }

  if (el.t === 'p') {
    for (let i = 0; i + 3 < el.p.length; i += 2) {
      const x1 = el.p[i];
      const y1 = el.p[i + 1];
      const x2 = el.p[i + 2];
      const y2 = el.p[i + 3];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(2, Math.ceil(len / 4));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
      }
    }
    if (pts.length === 0 && el.p.length >= 2) pts.push([el.p[0], el.p[1]]);
    return pts;
  }

  if (el.t === 'x') {
    const halfW = Math.max(12, el.s.length * el.sz * 0.34);
    const halfH = Math.max(6, el.sz * 0.55);
    for (let gx = -1; gx <= 1; gx++) {
      for (let gy = -1; gy <= 1; gy++) {
        pts.push([el.x + gx * halfW, el.y + gy * halfH]);
      }
    }
    return pts;
  }

  // Stamp element transformed from local space around (0, 0)
  const rad = ((el.r || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pushLocal = (lx: number, ly: number) => {
    pts.push([el.x + lx * cos - ly * sin, el.y + lx * sin + ly * cos]);
  };

  if (CIRCULAR_STAMPS.has(el.k)) {
    const r = Math.max(4, Math.min(el.w, el.h) / 2 - 1);
    const rimCount = 20;
    for (let i = 0; i < rimCount; i++) {
      const a = (Math.PI * 2 * i) / rimCount;
      pushLocal(Math.cos(a) * r, Math.sin(a) * r);
    }
    if (el.k === 'hollow_sphere' || el.k === 'solid_sphere') {
      for (let i = -3; i <= 3; i++) {
        const lx = (i / 3) * r;
        const ly = Math.sqrt(Math.max(0, 1 - (i / 3) ** 2)) * r * 0.28;
        pushLocal(lx, ly);
        pushLocal(lx, -ly);
      }
    }
    if (el.f !== 'none') {
      const ringCount = 3;
      for (let ri = 1; ri <= ringCount; ri++) {
        const rr = (ri / (ringCount + 1)) * r;
        const n = Math.max(6, ri * 6);
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n;
          pushLocal(Math.cos(a) * rr, Math.sin(a) * rr);
        }
      }
      pushLocal(0, 0);
    } else if (el.k === 'ring_annulus' || el.k === 'concentric') {
      const ir = r * 0.56;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        pushLocal(Math.cos(a) * ir, Math.sin(a) * ir);
      }
    } else if (el.k === 'com_dot' || el.k === 'charge_pos' || el.k === 'charge_neg') {
      pushLocal(0, 0);
    }
    return pts;
  }

  // General stamp: sample 7x7 grid (tightly fits triangles, wedges, cylinders, cones, rods, lenses)
  const hw = el.w / 2;
  const hh = el.h / 2;
  const stepsX = 6;
  const stepsY = 6;
  for (let ix = 0; ix <= stepsX; ix++) {
    for (let iy = 0; iy <= stepsY; iy++) {
      const lx = -hw + (ix / stepsX) * el.w;
      const ly = -hh + (iy / stepsY) * el.h;
      pushLocal(lx, ly);
    }
  }
  return pts;
}

/**
 * Automatically drops any shape/stroke/label that is completely erased by later
 * eraser strokes, and drops any dead eraser stroke that no longer touches any
 * remaining earlier element. Prevents erasing a sphere from INCREASING storage!
 */
export function pruneFullyErasedElements(doc: DiagramDoc): DiagramDoc {
  if (!doc.els.some((el) => el.t === 'e')) return doc;

  // Pass 1: Remove non-eraser elements that are 100% covered by later eraser strokes
  let els = doc.els.filter((el, idx) => {
    if (el.t === 'e') return true;
    const laterErasers = doc.els
      .slice(idx + 1)
      .filter((other): other is EraseElement => other.t === 'e');
    if (laterErasers.length === 0) return true;
    const samples = getElementSamplePoints(el);
    return !samples.every(([x, y]) => isPointErasedBy(x, y, laterErasers));
  });

  // Pass 2: Drop any eraser stroke that has no earlier element overlapping its bounds
  els = els.filter((el, idx) => {
    if (el.t !== 'e') return true;
    const erBounds = getElementBounds(el);
    for (let j = 0; j < idx; j++) {
      const prev = els[j];
      if (prev.t === 'e') continue;
      if (boundsOverlap(erBounds, getElementBounds(prev))) return true;
    }
    return false;
  });

  if (els.length === doc.els.length) return doc;
  return { ...doc, els };
}

/**
 * Sutherland-Hodgman clip of a square [-halfExtent, halfExtent]^2 against a
 * half-plane keeping points where nx * x + ny * y <= d.
 */
export function clipBoxByHalfPlane(
  halfExtent: number,
  clip: StampClip,
): Array<[number, number]> {
  const [nx, ny, d] = clip;
  let poly: Array<[number, number]> = [
    [-halfExtent, -halfExtent],
    [halfExtent, -halfExtent],
    [halfExtent, halfExtent],
    [-halfExtent, halfExtent],
  ];
  const out: Array<[number, number]> = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = nx * a[0] + ny * a[1] - d;
    const db = nx * b[0] + ny * b[1] - d;
    const aIn = da <= 0;
    const bIn = db <= 0;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = da / (da - db || 1e-6);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    } else if (!aIn && bIn) {
      const t = da / (da - db || 1e-6);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      out.push(b);
    }
  }
  return out;
}

function getLocalStampSamples(el: StampElement): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  if (CIRCULAR_STAMPS.has(el.k)) {
    const r = Math.max(4, Math.min(el.w, el.h) / 2 - 1);
    const rimCount = 20;
    for (let i = 0; i < rimCount; i++) {
      const a = (Math.PI * 2 * i) / rimCount;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    if (el.k === 'hollow_sphere' || el.k === 'solid_sphere') {
      for (let i = -3; i <= 3; i++) {
        const lx = (i / 3) * r;
        const ly = Math.sqrt(Math.max(0, 1 - (i / 3) ** 2)) * r * 0.28;
        pts.push([lx, ly], [lx, -ly]);
      }
    }
    if (el.f !== 'none') {
      for (let ri = 1; ri <= 3; ri++) {
        const rr = (ri / 4) * r;
        const n = Math.max(6, ri * 6);
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n;
          pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
        }
      }
      pts.push([0, 0]);
    } else if (el.k === 'ring_annulus' || el.k === 'concentric') {
      const ir = r * 0.56;
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        pts.push([Math.cos(a) * ir, Math.sin(a) * ir]);
      }
    } else if (el.k === 'com_dot' || el.k === 'charge_pos' || el.k === 'charge_neg') {
      pts.push([0, 0]);
    }
    return pts;
  }
  const hw = el.w / 2;
  const hh = el.h / 2;
  for (let ix = 0; ix <= 6; ix++) {
    for (let iy = 0; iy <= 6; iy++) {
      pts.push([-hw + (ix / 6) * el.w, -hh + (iy / 6) * el.h]);
    }
  }
  return pts;
}

function isLocalPointErasedByStampCutouts(
  lx: number,
  ly: number,
  cp?: StampClip[],
  er?: StampErase[],
): boolean {
  if (cp) {
    for (const [nx, ny, d] of cp) {
      if (nx * lx + ny * ly > d - 0.5) return true;
    }
  }
  if (er) {
    for (const cut of er) {
      if (cut.sh && isPointCoveredByShield(lx, ly, cut.sh)) continue;
      const radius = cut.sz / 2 - 0.5;
      if (radius <= 0) continue;
      for (let i = 0; i + 1 < cut.p.length; i += 2) {
        const x1 = cut.p[i];
        const y1 = cut.p[i + 1];
        const x2 = i + 3 < cut.p.length ? cut.p[i + 2] : x1;
        const y2 = i + 3 < cut.p.length ? cut.p[i + 3] : y1;
        if (distToSegment(lx, ly, x1, y1, x2, y2) <= radius) return true;
      }
    }
  }
  return false;
}

function worldToLocalPoint(
  wx: number,
  wy: number,
  el: StampElement,
): [number, number] {
  const rad = -((el.r || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = wx - el.x;
  const dy = wy - el.y;
  return [dx * cos - dy * sin, dx * sin + dy * cos];
}

function worldShieldToLocal(sh: EraseShield, el: StampElement): EraseShield {
  const [lcx, lcy] = worldToLocalPoint(sh[0], sh[1], el);
  return [
    Math.round(lcx * 10) / 10,
    Math.round(lcy * 10) / 10,
    sh[2],
    sh[3],
    Math.round((sh[4] - (el.r || 0)) * 10) / 10,
  ];
}

function worldHalfPlaneToLocal(
  nxW: number,
  nyW: number,
  dW: number,
  el: StampElement,
): StampClip {
  const rad = ((el.r || 0) * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const nxL = nxW * cosR + nyW * sinR;
  const nyL = -nxW * sinR + nyW * cosR;
  const dL = dW - (nxW * el.x + nyW * el.y);
  return [
    Math.round(nxL * 100) / 100,
    Math.round(nyL * 100) / 100,
    Math.round(dL * 10) / 10,
  ];
}

function splitLineByEraser(
  el: LineElement,
  eraser: EraseElement,
): LineElement[] {
  const len = Math.hypot(el.x2 - el.x1, el.y2 - el.y1);
  if (len < 1) return isPointErasedBy(el.x1, el.y1, [eraser]) ? [] : [el];

  const steps = Math.max(12, Math.ceil(len / 1.5));
  const kept: boolean[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = el.x1 + (el.x2 - el.x1) * t;
    const py = el.y1 + (el.y2 - el.y1) * t;
    kept.push(!isPointErasedBy(px, py, [eraser]));
  }

  const out: LineElement[] = [];
  let startIdx: number | null = null;
  for (let i = 0; i <= steps; i++) {
    if (kept[i] && startIdx === null) {
      startIdx = i;
    } else if ((!kept[i] || i === steps) && startIdx !== null) {
      const endIdx = kept[i] ? i : i - 1;
      if (endIdx > startIdx) {
        const t1 = startIdx / steps;
        const t2 = endIdx / steps;
        const x1 = Math.round((el.x1 + (el.x2 - el.x1) * t1) * 10) / 10;
        const y1 = Math.round((el.y1 + (el.y2 - el.y1) * t1) * 10) / 10;
        const x2 = Math.round((el.x1 + (el.x2 - el.x1) * t2) * 10) / 10;
        const y2 = Math.round((el.y1 + (el.y2 - el.y1) * t2) * 10) / 10;
        if (Math.hypot(x2 - x1, y2 - y1) >= 2.2) {
          const keepStartArrow = el.a === 2 && t1 <= 0.04;
          const keepEndArrow = (el.a === 1 || el.a === 2) && t2 >= 0.96;
          const a: 0 | 1 | 2 =
            keepStartArrow && keepEndArrow ? 2 : keepEndArrow ? 1 : 0;
          out.push({
            ...el,
            id: out.length === 0 ? el.id : makeElementId(),
            x1,
            y1,
            x2,
            y2,
            a,
          });
        }
      }
      startIdx = null;
    }
  }
  return out;
}

function splitPathByEraser(
  el: PathElement,
  eraser: EraseElement,
  simplifyOnSplit = true,
): PathElement[] {
  const dense: Array<[number, number]> = [];
  for (let i = 0; i + 3 < el.p.length; i += 2) {
    const x1 = el.p[i];
    const y1 = el.p[i + 1];
    const x2 = el.p[i + 2];
    const y2 = el.p[i + 3];
    const segLen = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(segLen / 2.4));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      dense.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  if (el.p.length >= 2) {
    dense.push([el.p[el.p.length - 2], el.p[el.p.length - 1]]);
  }
  if (dense.length < 2) return [];

  const runs: number[][] = [];
  let current: number[] = [];
  let hitAny = false;
  for (let i = 0; i < dense.length; i++) {
    const [px, py] = dense[i];
    const erased = isPointErasedBy(px, py, [eraser]);
    if (erased) {
      hitAny = true;
      if (current.length >= 4) runs.push(current);
      current = [];
    } else {
      current.push(px, py);
    }
  }
  if (current.length >= 4) runs.push(current);
  if (!hitAny) return [el];

  const out: PathElement[] = [];
  for (const run of runs) {
    const pts = simplifyOnSplit ? simplifyFlatPoints(run, 1.1, 48) : run.map((v) => Math.round(v));
    if (pts.length < 4) continue;
    let totalLen = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      totalLen += Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
    }
    if (totalLen < 2.2) continue;
    out.push({
      ...el,
      id: out.length === 0 ? el.id : makeElementId(),
      p: pts,
    });
  }
  return out;
}

/**
 * Applies an eraser stroke DESTRUCTIVELY directly onto diagram elements:
 * - Lines & freehand paths are geometrically trimmed/split (shrinking JSON size!)
 * - Touched text labels are deleted
 * - Stamps receive local-space cutouts or ultra-compact ruler half-plane clips
 *   (so moving/rotating a half-erased sphere ALWAYS keeps the erased half gone!)
 * - Fully erased elements vanish completely (0 bytes)
 * - Never appends a global overlay EraseElement!
 */
export function applyEraserToDoc(
  doc: DiagramDoc,
  eraserWorldPts: number[],
  eraserSize: number,
  rulerShield?: EraseShield,
  finalize = true,
): DiagramDoc {
  if (eraserWorldPts.length < 2) return doc;
  const pts =
    eraserWorldPts.length === 2
      ? [eraserWorldPts[0], eraserWorldPts[1], eraserWorldPts[0], eraserWorldPts[1]]
      : eraserWorldPts;
  const eraser: EraseElement = {
    id: '_er',
    t: 'e',
    p: pts,
    sz: eraserSize,
    ...(rulerShield ? { sh: rulerShield } : {}),
  };
  const erBounds = getElementBounds(eraser);
  const nextEls: DiagramElement[] = [];
  let changed = false;

  for (const el of doc.els) {
    if (el.t === 'e') {
      // Keep any legacy mask element as-is (pruned at end if unused)
      nextEls.push(el);
      continue;
    }

    if (!boundsOverlap(erBounds, getElementBounds(el))) {
      nextEls.push(el);
      continue;
    }

    if (el.t === 'l') {
      const pieces = splitLineByEraser(el, eraser);
      if (pieces.length !== 1 || pieces[0] !== el) changed = true;
      nextEls.push(...pieces);
      continue;
    }

    if (el.t === 'p') {
      const pieces = splitPathByEraser(el, eraser, finalize);
      if (pieces.length !== 1 || pieces[0] !== el) changed = true;
      nextEls.push(...pieces);
      continue;
    }

    if (el.t === 'x') {
      const samples = getElementSamplePoints(el);
      let hits = 0;
      for (const [sx, sy] of samples) {
        if (isPointErasedBy(sx, sy, [eraser])) hits++;
      }
      if (hits >= Math.max(2, Math.ceil(samples.length * 0.35))) {
        changed = true;
        continue; // Delete text label cleanly
      }
      nextEls.push(el);
      continue;
    }

    // Stamp element (sphere, block, cylinder, cone, lens, etc.)
    const localSamples = getLocalStampSamples(el);
    const rad = ((el.r || 0) * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);

    // Check which un-erased local samples the new eraser stroke hits
    let newlyHit = 0;
    let remainingAfter = 0;
    const hitWorldPts: Array<[number, number]> = [];
    for (const [lx, ly] of localSamples) {
      if (isLocalPointErasedByStampCutouts(lx, ly, el.cp, el.er)) continue;
      const wx = el.x + lx * cosR - ly * sinR;
      const wy = el.y + lx * sinR + ly * cosR;
      if (isPointErasedBy(wx, wy, [eraser])) {
        newlyHit++;
        hitWorldPts.push([wx, wy]);
      } else {
        remainingAfter++;
      }
    }

    if (newlyHit === 0) {
      nextEls.push(el);
      continue;
    }

    changed = true;
    if (remainingAfter === 0) {
      // Stamp is 100% erased — delete it completely (0 bytes!)
      continue;
    }

    let nextCp = el.cp ? el.cp.map((c) => [...c] as StampClip) : undefined;
    let nextEr = el.er
      ? el.er.map((cut) => ({
          p: cut.p.slice(),
          sz: cut.sz,
          ...(cut.sh ? { sh: [...cut.sh] as EraseShield } : {}),
        }))
      : undefined;

    // If erasing WITH the ruler, check whether this cleanly slices off one side
    // of the stamp → collapse to ONE ultra-compact ~14-byte local half-plane clip!
    let collapsedToClip = false;
    if (rulerShield && hitWorldPts.length > 0) {
      const [rcx, rcy, , hh, deg] = rulerShield;
      const rRad = (deg * Math.PI) / 180;
      const vx = -Math.sin(rRad);
      const vy = Math.cos(rRad);
      let topSideTotal = 0;
      let topSideHit = 0;
      let botSideTotal = 0;
      let botSideHit = 0;

      for (const [lx, ly] of localSamples) {
        if (isLocalPointErasedByStampCutouts(lx, ly, nextCp, nextEr)) continue;
        const wx = el.x + lx * cosR - ly * sinR;
        const wy = el.y + lx * sinR + ly * cosR;
        const v = (wx - rcx) * vx + (wy - rcy) * vy;
        const hit = isPointErasedBy(wx, wy, [eraser]);
        if (v > hh) {
          botSideTotal++;
          if (hit) botSideHit++;
        } else if (v < -hh) {
          topSideTotal++;
          if (hit) topSideHit++;
        }
      }

      if (botSideHit > 0 && topSideHit === 0 && botSideTotal > 0 && botSideHit / botSideTotal >= 0.58) {
        const dW = vx * rcx + vy * rcy + hh;
        const clip = worldHalfPlaneToLocal(vx, vy, dW, el);
        nextCp = [...(nextCp || []), clip].slice(-6);
        collapsedToClip = true;
      } else if (topSideHit > 0 && botSideHit === 0 && topSideTotal > 0 && topSideHit / topSideTotal >= 0.58) {
        const dW = -vx * rcx - vy * rcy + hh;
        const clip = worldHalfPlaneToLocal(-vx, -vy, dW, el);
        nextCp = [...(nextCp || []), clip].slice(-6);
        collapsedToClip = true;
      }
    }

    if (collapsedToClip && nextCp) {
      // Drop any local eraser strokes that are now completely cut off by the half-plane clip
      if (nextEr) {
        nextEr = nextEr.filter((cut) => {
          for (let i = 0; i + 1 < cut.p.length; i += 2) {
            const lx = cut.p[i];
            const ly = cut.p[i + 1];
            const inside = nextCp!.every(([nx, ny, d]) => nx * lx + ny * ly <= d + cut.sz / 2);
            if (inside) return true;
          }
          return false;
        });
        if (nextEr.length === 0) nextEr = undefined;
      }
    } else {
      // Attach compact local-space eraser cutout (moves/rotates WITH the stamp!)
      const localPts: number[] = [];
      for (let i = 0; i + 1 < pts.length; i += 2) {
        const [lx, ly] = worldToLocalPoint(pts[i], pts[i + 1], el);
        localPts.push(Math.round(lx * 10) / 10, Math.round(ly * 10) / 10);
      }
      const simplifiedLocal = finalize
        ? simplifyFlatPoints(localPts, 2.0, 22)
        : localPts;
      if (simplifiedLocal.length >= 4) {
        const localSh = rulerShield ? worldShieldToLocal(rulerShield, el) : undefined;
        const cut: StampErase = {
          p: simplifiedLocal,
          sz: eraserSize,
          ...(localSh ? { sh: localSh } : {}),
        };
        nextEr = [...(nextEr || []), cut].slice(-12);
      }
    }

    // Re-check if stamp is now fully erased after applying clips/cutouts
    const anyLeft = localSamples.some(
      ([lx, ly]) => !isLocalPointErasedByStampCutouts(lx, ly, nextCp, nextEr),
    );
    if (!anyLeft) continue;

    nextEls.push({
      ...el,
      ...(nextCp && nextCp.length > 0 ? { cp: nextCp } : { cp: undefined }),
      ...(nextEr && nextEr.length > 0 ? { er: nextEr } : { er: undefined }),
    });
  }

  if (!changed) return doc;
  return pruneFullyErasedElements({ ...doc, els: nextEls });
}

export function simplifyDiagramDoc(doc: DiagramDoc): DiagramDoc {
  const simplified: DiagramDoc = {
    ...doc,
    els: doc.els.map((el) => {
      if (el.t === 'p' || el.t === 'e') {
        return {
          ...el,
          p: simplifyFlatPoints(el.p, 3.8, 22),
        };
      }
      if (el.t === 's' && el.er) {
        return {
          ...el,
          er: el.er.map((cut) => ({
            ...cut,
            p: simplifyFlatPoints(cut.p, 3.2, 14),
          })),
        };
      }
      return el;
    }),
  };
  return pruneFullyErasedElements(simplified);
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
      if (el.d !== 0) out.d = el.d;
      if (el.cp && el.cp.length > 0) {
        out.cp = el.cp.slice(0, 6).map(([nx, ny, d]) => [
          Math.round(nx * 100) / 100,
          Math.round(ny * 100) / 100,
          Math.round(d * 10) / 10,
        ]);
      }
      if (el.er && el.er.length > 0) {
        out.er = el.er.slice(0, 12).map((cut) => {
          const item: Record<string, unknown> = {
            p: cut.p.slice(0, MAX_PATH_POINTS).map((n) => Math.round(n)),
          };
          const sz = clamp(Math.round(cut.sz), 4, 40);
          if (sz !== 12) item.sz = sz;
          if (cut.sh && cut.sh.length === 5) {
            item.sh = [
              Math.round(cut.sh[0]),
              Math.round(cut.sh[1]),
              clamp(Math.round(cut.sh[2]), 1, DIAGRAM_WIDTH),
              clamp(Math.round(cut.sh[3]), 1, DIAGRAM_HEIGHT),
              Math.round(cut.sh[4]) % 360,
            ];
          }
          return item;
        });
      }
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
      if (el.d !== 0) out.d = el.d;
      if (el.c !== 'ink') out.c = el.c;
      return out;
    }
    if (el.t === 'p') {
      const out: Record<string, unknown> = {
        t: 'p',
        p: el.p.slice(0, MAX_PATH_POINTS).map((n) => Math.round(n)),
      };
      if (el.c !== 'ink') out.c = el.c;
      if (el.d !== 0) out.d = el.d;
      return out;
    }
    if (el.t === 'e') {
      const out: Record<string, unknown> = {
        t: 'e',
        p: el.p.slice(0, MAX_PATH_POINTS).map((n) => Math.round(n)),
      };
      const sz = clamp(Math.round(el.sz), 4, 40);
      if (sz !== 12) out.sz = sz;
      if (el.sh && el.sh.length === 5) {
        out.sh = [
          Math.round(el.sh[0]),
          Math.round(el.sh[1]),
          clamp(Math.round(el.sh[2]), 1, DIAGRAM_WIDTH),
          clamp(Math.round(el.sh[3]), 1, DIAGRAM_HEIGHT),
          Math.round(el.sh[4]) % 360,
        ];
      }
      return out;
    }
    const out: Record<string, unknown> = {
      t: 'x',
      x: Math.round(el.x),
      y: Math.round(el.y),
      s: el.s.slice(0, MAX_LABEL_LENGTH),
    };
    if (el.sz !== 12) out.sz = clamp(Math.round(el.sz), 8, 28);
    if (el.c !== 'ink') out.c = el.c;
    return out;
  });

  if (!doc.els.some((el) => el.t !== 'e') || compactEls.length === 0) return '';
  const payload: Record<string, unknown> = {
    v: 1,
    w: DIAGRAM_WIDTH,
    h: DIAGRAM_HEIGHT,
    els: compactEls,
  };
  if (typeof doc.vh === 'number' && Number.isFinite(doc.vh)) {
    const roundedVh = clamp(Math.round(doc.vh), MIN_DIAGRAM_VIEW_HEIGHT, MAX_DIAGRAM_VIEW_HEIGHT);
    if (roundedVh !== DEFAULT_DIAGRAM_VIEW_HEIGHT) {
      payload.vh = roundedVh;
    }
  }
  return JSON.stringify(payload);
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
      vh?: unknown;
      els?: unknown;
    };
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.els)) return null;
    const vh =
      typeof parsed.vh === 'number' && Number.isFinite(parsed.vh)
        ? clamp(Math.round(parsed.vh), MIN_DIAGRAM_VIEW_HEIGHT, MAX_DIAGRAM_VIEW_HEIGHT)
        : undefined;

    const w = safeNum(parsed.w, DIAGRAM_WIDTH, 120, 800);
    const h = safeNum(parsed.h, DIAGRAM_HEIGHT, 80, 500);
    const els: DiagramElement[] = [];

    for (const rawEl of parsed.els.slice(0, MAX_DIAGRAM_ELEMENTS)) {
      if (!rawEl || typeof rawEl !== 'object') continue;
      const el = rawEl as Record<string, unknown>;

      if (el.t === 's' && typeof el.k === 'string' && STAMP_MAP.has(el.k as StampKey)) {
        let cp: StampClip[] | undefined;
        if (Array.isArray(el.cp)) {
          const validClips: StampClip[] = [];
          for (const c of el.cp.slice(0, 6)) {
            if (Array.isArray(c) && c.length === 3) {
              const nx = Number(c[0]);
              const ny = Number(c[1]);
              const d = Number(c[2]);
              if (Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(d)) {
                validClips.push([
                  clamp(Math.round(nx * 100) / 100, -1, 1),
                  clamp(Math.round(ny * 100) / 100, -1, 1),
                  clamp(Math.round(d * 10) / 10, -w * 2, w * 2),
                ]);
              }
            }
          }
          if (validClips.length > 0) cp = validClips;
        }
        let er: StampErase[] | undefined;
        if (Array.isArray(el.er)) {
          const validEr: StampErase[] = [];
          for (const rawCut of el.er.slice(0, 12)) {
            if (!rawCut || typeof rawCut !== 'object') continue;
            const cut = rawCut as Record<string, unknown>;
            if (!Array.isArray(cut.p)) continue;
            const pts: number[] = [];
            for (let i = 0; i + 1 < Math.min(cut.p.length, MAX_PATH_POINTS); i += 2) {
              pts.push(safeNum(cut.p[i], 0, -w * 2, w * 2));
              pts.push(safeNum(cut.p[i + 1], 0, -h * 2, h * 2));
            }
            if (pts.length >= 4) {
              let sh: EraseShield | undefined;
              if (Array.isArray(cut.sh) && cut.sh.length === 5) {
                sh = [
                  safeNum(cut.sh[0], 0, -w * 2, w * 2),
                  safeNum(cut.sh[1], 0, -h * 2, h * 2),
                  safeNum(cut.sh[2], 120, 1, w),
                  safeNum(cut.sh[3], 13, 1, h),
                  safeNum(cut.sh[4], 0, -360, 360),
                ];
              }
              validEr.push({
                p: pts,
                sz: safeNum(cut.sz, 12, 4, 40),
                ...(sh ? { sh } : {}),
              });
            }
          }
          if (validEr.length > 0) er = validEr;
        }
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
          d: el.d === 1 ? 1 : el.d === 2 ? 2 : 0,
          ...(cp ? { cp } : {}),
          ...(er ? { er } : {}),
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
          d: el.d === 1 ? 1 : el.d === 2 ? 2 : 0,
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
            d: el.d === 1 ? 1 : el.d === 2 ? 2 : 0,
          });
        }
      } else if (el.t === 'e' && Array.isArray(el.p)) {
        const pts: number[] = [];
        for (let i = 0; i + 1 < Math.min(el.p.length, MAX_PATH_POINTS); i += 2) {
          pts.push(safeNum(el.p[i], 0, -w, w * 2));
          pts.push(safeNum(el.p[i + 1], 0, -h, h * 2));
        }
        if (pts.length >= 4) {
          let sh: EraseShield | undefined;
          if (Array.isArray(el.sh) && el.sh.length === 5) {
            sh = [
              safeNum(el.sh[0], w / 2, -w, w * 2),
              safeNum(el.sh[1], h / 2, -h, h * 2),
              safeNum(el.sh[2], 120, 1, w),
              safeNum(el.sh[3], 13, 1, h),
              safeNum(el.sh[4], 0, -360, 360),
            ];
          }
          els.push({
            id: makeElementId(),
            t: 'e',
            p: pts,
            sz: safeNum(el.sz, 12, 4, 40),
            ...(sh ? { sh } : {}),
          });
        }
      } else if (el.t === 'x' && typeof el.s === 'string' && el.s.trim()) {
        els.push({
          id: makeElementId(),
          t: 'x',
          x: safeNum(el.x, w / 2, -w, w * 2),
          y: safeNum(el.y, h / 2, -h, h * 2),
          s: el.s.slice(0, MAX_LABEL_LENGTH),
          sz: safeNum(el.sz, 12, 8, 28),
          c: safeColor(el.c),
        });
      }
    }

    return vh !== undefined ? { v: 1, w, h, vh, els } : { v: 1, w, h, els };
  } catch {
    return null;
  }
}

export function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}
