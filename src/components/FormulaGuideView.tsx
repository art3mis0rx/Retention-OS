import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FlaskConical, Plus, Search } from 'lucide-react';
import type { StreamId } from '../types';
import { MathFormula } from './MathText';

type DictSubject = 'Maths' | 'Physics' | 'Chemistry' | 'Commerce' | 'Greek';

interface SymbolEntry {
  id: string;
  subject: DictSubject;
  category: string;
  name: string;
  latex: string;
}

const SYMBOL_DICTIONARY: SymbolEntry[] = [
  // ===================== MATHEMATICS =====================
  // Calculus & Operators
  { id: 'm-int', subject: 'Maths', category: 'Calculus & Operators', name: 'Integration', latex: '\\int' },
  { id: 'm-int-lim', subject: 'Maths', category: 'Calculus & Operators', name: 'Definite integral', latex: '\\int_{a}^{b}' },
  { id: 'm-iint', subject: 'Maths', category: 'Calculus & Operators', name: 'Double integral', latex: '\\iint' },
  { id: 'm-iiint', subject: 'Maths', category: 'Calculus & Operators', name: 'Triple integral', latex: '\\iiint' },
  { id: 'm-oint', subject: 'Maths', category: 'Calculus & Operators', name: 'Closed / contour integral', latex: '\\oint' },
  { id: 'm-deriv', subject: 'Maths', category: 'Calculus & Operators', name: 'Derivative', latex: '\\frac{d}{dx}' },
  { id: 'm-partial', subject: 'Maths', category: 'Calculus & Operators', name: 'Partial derivative', latex: '\\partial' },
  { id: 'm-nabla', subject: 'Maths', category: 'Calculus & Operators', name: 'Del / gradient', latex: '\\nabla' },
  { id: 'm-lim', subject: 'Maths', category: 'Calculus & Operators', name: 'Limit', latex: '\\lim_{x \\to 0}' },
  { id: 'm-sum', subject: 'Maths', category: 'Calculus & Operators', name: 'Summation', latex: '\\sum_{i=1}^{n}' },
  { id: 'm-prod', subject: 'Maths', category: 'Calculus & Operators', name: 'Product', latex: '\\prod_{i=1}^{n}' },
  { id: 'm-infty', subject: 'Maths', category: 'Calculus & Operators', name: 'Infinity', latex: '\\infty' },
  { id: 'm-pm', subject: 'Maths', category: 'Calculus & Operators', name: 'Plus or minus', latex: '\\pm' },
  { id: 'm-mp', subject: 'Maths', category: 'Calculus & Operators', name: 'Minus or plus', latex: '\\mp' },
  { id: 'm-times', subject: 'Maths', category: 'Calculus & Operators', name: 'Cross / multiply', latex: '\\times' },
  { id: 'm-cdot', subject: 'Maths', category: 'Calculus & Operators', name: 'Dot product', latex: '\\cdot' },
  { id: 'm-div', subject: 'Maths', category: 'Calculus & Operators', name: 'Division', latex: '\\div' },

  // Fractions, Powers, Roots & Brackets
  { id: 'm-frac', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Fraction', latex: '\\frac{a}{b}' },
  { id: 'm-sup', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Power / superscript', latex: 'x^{n}' },
  { id: 'm-sub', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Subscript', latex: 'x_{n}' },
  { id: 'm-sqrt', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Square root', latex: '\\sqrt{x}' },
  { id: 'm-nthroot', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'nth root', latex: '\\sqrt[n]{x}' },
  { id: 'm-binom', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Binomial / nCr', latex: '\\binom{n}{r}' },
  { id: 'm-floor', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Greatest integer (floor)', latex: '\\lfloor x \\rfloor' },
  { id: 'm-ceil', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Ceiling function', latex: '\\lceil x \\rceil' },
  { id: 'm-norm', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Magnitude / norm', latex: '\\|\\vec{v}\\|' },
  { id: 'm-lr', subject: 'Maths', category: 'Fractions, Powers & Roots', name: 'Auto-sized brackets', latex: '\\left( \\frac{a}{b} \\right)' },

  // Relations, Sets, Logic & Vectors
  { id: 'm-leq', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Less than or equal', latex: '\\leq' },
  { id: 'm-geq', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Greater than or equal', latex: '\\geq' },
  { id: 'm-neq', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Not equal', latex: '\\neq' },
  { id: 'm-approx', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Approximately equal', latex: '\\approx' },
  { id: 'm-equiv', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Identical / congruent', latex: '\\equiv' },
  { id: 'm-propto', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Proportional to', latex: '\\propto' },
  { id: 'm-in', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Belongs to', latex: '\\in' },
  { id: 'm-notin', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Does not belong to', latex: '\\notin' },
  { id: 'm-subset', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Proper subset', latex: '\\subset' },
  { id: 'm-subseteq', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Subset or equal', latex: '\\subseteq' },
  { id: 'm-cup', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Union', latex: '\\cup' },
  { id: 'm-cap', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Intersection', latex: '\\cap' },
  { id: 'm-empty', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Empty set', latex: '\\emptyset' },
  { id: 'm-reals', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Real numbers', latex: '\\mathbb{R}' },
  { id: 'm-complex', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Complex numbers', latex: '\\mathbb{C}' },
  { id: 'm-ints', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Integers', latex: '\\mathbb{Z}' },
  { id: 'm-nats', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Natural numbers', latex: '\\mathbb{N}' },
  { id: 'm-forall', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'For all', latex: '\\forall' },
  { id: 'm-exists', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'There exists', latex: '\\exists' },
  { id: 'm-implies', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Implies', latex: '\\implies' },
  { id: 'm-iff', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'If and only if', latex: '\\iff' },
  { id: 'm-therefore', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Therefore', latex: '\\therefore' },
  { id: 'm-because', subject: 'Maths', category: 'Relations, Sets & Logic', name: 'Because / since', latex: '\\because' },

  // Vectors, Matrices & Geometry
  { id: 'm-vec', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Vector arrow', latex: '\\vec{a}' },
  { id: 'm-hat', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Unit vector hat', latex: '\\hat{i}' },
  { id: 'm-bar', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Bar / conjugate', latex: '\\bar{z}' },
  { id: 'm-perp', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Perpendicular', latex: '\\perp' },
  { id: 'm-parallel', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Parallel', latex: '\\parallel' },
  { id: 'm-angle', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Angle', latex: '\\angle' },
  { id: 'm-triangle', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Triangle', latex: '\\triangle' },
  { id: 'm-pmatrix', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Matrix (2×2)', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { id: 'm-vmatrix', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Determinant (2×2)', latex: '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}' },
  { id: 'm-cases', subject: 'Maths', category: 'Vectors, Matrices & Geometry', name: 'Piecewise cases', latex: '\\begin{cases} x & x \\geq 0 \\\\ -x & x < 0 \\end{cases}' },

  // ===================== PHYSICS =====================
  { id: 'p-delta', subject: 'Physics', category: 'Mechanics & Motion', name: 'Change / finite difference', latex: '\\Delta' },
  { id: 'p-dot', subject: 'Physics', category: 'Mechanics & Motion', name: 'First time derivative', latex: '\\dot{x}' },
  { id: 'p-ddot', subject: 'Physics', category: 'Mechanics & Motion', name: 'Second time derivative', latex: '\\ddot{x}' },
  { id: 'p-vec-f', subject: 'Physics', category: 'Mechanics & Motion', name: 'Force vector', latex: '\\vec{F}' },
  { id: 'p-torque', subject: 'Physics', category: 'Mechanics & Motion', name: 'Torque vector', latex: '\\vec{\\tau}' },
  { id: 'p-omega', subject: 'Physics', category: 'Mechanics & Motion', name: 'Angular velocity', latex: '\\omega' },
  { id: 'p-alpha', subject: 'Physics', category: 'Mechanics & Motion', name: 'Angular acceleration', latex: '\\alpha' },
  { id: 'p-lambda', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Wavelength', latex: '\\lambda' },
  { id: 'p-nu', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Frequency', latex: '\\nu' },
  { id: 'p-phi', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Phase angle', latex: '\\phi' },
  { id: 'p-gamma', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Adiabatic index', latex: '\\gamma' },
  { id: 'p-eta', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Efficiency / viscosity', latex: '\\eta' },
  { id: 'p-mu', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Refractive index / friction', latex: '\\mu' },
  { id: 'p-degree', subject: 'Physics', category: 'Waves, Optics & Thermo', name: 'Degree symbol', latex: '^{\\circ}' },
  { id: 'p-eps0', subject: 'Physics', category: 'Electromagnetism', name: 'Permittivity of free space', latex: '\\varepsilon_{0}' },
  { id: 'p-mu0', subject: 'Physics', category: 'Electromagnetism', name: 'Permeability of free space', latex: '\\mu_{0}' },
  { id: 'p-flux', subject: 'Physics', category: 'Electromagnetism', name: 'Electric / magnetic flux', latex: '\\Phi_{B}' },
  { id: 'p-emf', subject: 'Physics', category: 'Electromagnetism', name: 'Induced EMF', latex: '\\mathcal{E}' },
  { id: 'p-ohm', subject: 'Physics', category: 'Electromagnetism', name: 'Ohm (resistance unit)', latex: '\\Omega' },
  { id: 'p-rho', subject: 'Physics', category: 'Electromagnetism', name: 'Resistivity / volume density', latex: '\\rho' },
  { id: 'p-sigma', subject: 'Physics', category: 'Electromagnetism', name: 'Surface charge / conductivity', latex: '\\sigma' },
  { id: 'p-chi', subject: 'Physics', category: 'Electromagnetism', name: 'Magnetic susceptibility', latex: '\\chi_{m}' },
  { id: 'p-hbar', subject: 'Physics', category: 'Modern & Nuclear Physics', name: 'Reduced Planck constant', latex: '\\hbar' },
  { id: 'p-angstrom', subject: 'Physics', category: 'Modern & Nuclear Physics', name: 'Angstrom unit', latex: '\\text{\\AA}' },
  { id: 'p-nuclide', subject: 'Physics', category: 'Modern & Nuclear Physics', name: 'Nuclide / isotope', latex: '{}^{A}_{Z}\\text{X}' },
  { id: 'p-psi', subject: 'Physics', category: 'Modern & Nuclear Physics', name: 'Wave function', latex: '\\psi' },

  // ===================== CHEMISTRY =====================
  { id: 'c-rarr', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Forward reaction arrow', latex: '\\rightarrow' },
  { id: 'c-larr', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Backward reaction arrow', latex: '\\leftarrow' },
  { id: 'c-eq', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Reversible equilibrium', latex: '\\rightleftharpoons' },
  { id: 'c-res', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Resonance arrow', latex: '\\longleftrightarrow' },
  { id: 'c-xabove', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Arrow with heat / reagent above', latex: '\\xrightarrow{\\Delta}' },
  { id: 'c-xfull', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Arrow with reagent above & below', latex: '\\xrightarrow[\\text{cat.}]{\\text{H}^{+}}' },
  { id: 'c-gas', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Gas evolved', latex: '\\uparrow' },
  { id: 'c-ppt', subject: 'Chemistry', category: 'Reaction Arrows & States', name: 'Precipitate formed', latex: '\\downarrow' },
  { id: 'c-text', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Upright element text', latex: '\\text{H}_{2}\\text{O}' },
  { id: 'c-cation', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Positive ion charge', latex: '\\text{Fe}^{3+}' },
  { id: 'c-anion', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Negative ion charge', latex: '\\text{SO}_{4}^{2-}' },
  { id: 'c-ox', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Oxidation state above atom', latex: '\\overset{+7}{\\text{Mn}}' },
  { id: 'c-hydrate', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Hydrate center dot', latex: '\\cdot' },
  { id: 'c-double', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Double bond', latex: '\\text{C}=\\text{C}' },
  { id: 'c-triple', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Triple bond', latex: '\\text{C}\\equiv\\text{C}' },
  { id: 'c-dplus', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Partial positive charge', latex: '\\delta^{+}' },
  { id: 'c-dminus', subject: 'Chemistry', category: 'Formulas, Bonds & Charges', name: 'Partial negative charge', latex: '\\delta^{-}' },
  { id: 'c-std', subject: 'Chemistry', category: 'Physical & Coordination', name: 'Standard state superscript', latex: '^{\\circ}' },
  { id: 'c-molar', subject: 'Chemistry', category: 'Physical & Coordination', name: 'Molar conductivity', latex: '\\Lambda_{m}^{\\circ}' },
  { id: 'c-cft', subject: 'Chemistry', category: 'Physical & Coordination', name: 'Octahedral crystal field splitting', latex: '\\Delta_{o}' },
  { id: 'c-t2g', subject: 'Chemistry', category: 'Physical & Coordination', name: 'd-orbital split levels', latex: 't_{2g},\\ e_{g}' },
  { id: 'c-hybrid', subject: 'Chemistry', category: 'Physical & Coordination', name: 'Orbital hybridization', latex: '\\text{sp}^{3}\\text{d}^{2}' },

  // ===================== COMMERCE & ECONOMICS =====================
  { id: 'cm-cr', subject: 'Commerce', category: 'Accounting Ratios & Valuation', name: 'Current ratio', latex: '\\text{CR} = \\frac{\\text{Current Assets}}{\\text{Current Liabilities}}' },
  { id: 'cm-qr', subject: 'Commerce', category: 'Accounting Ratios & Valuation', name: 'Quick / liquid ratio', latex: '\\text{QR} = \\frac{\\text{Quick Assets}}{\\text{Current Liabilities}}' },
  { id: 'cm-de', subject: 'Commerce', category: 'Accounting Ratios & Valuation', name: 'Debt-equity ratio', latex: '\\text{D/E} = \\frac{\\text{Long-term Debt}}{\\text{Shareholders\\textquotesingle\\ Funds}}' },
  { id: 'cm-gw', subject: 'Commerce', category: 'Accounting Ratios & Valuation', name: 'Goodwill (Super Profit)', latex: '\\text{Goodwill} = \\text{Super Profit} \\times n' },
  { id: 'cm-sac', subject: 'Commerce', category: 'Accounting Ratios & Valuation', name: 'Sacrificing ratio', latex: '\\text{Sacrifice} = \\text{Old Share} - \\text{New Share}' },
  { id: 'cm-slm', subject: 'Commerce', category: 'Depreciation & Finance', name: 'SLM depreciation', latex: '\\text{Dep.} = \\frac{\\text{Cost} - \\text{Scrap Value}}{\\text{Useful Life}}' },
  { id: 'cm-ci', subject: 'Commerce', category: 'Depreciation & Finance', name: 'Compound amount', latex: 'A = P\\left(1 + \\frac{r}{100}\\right)^{n}' },
  { id: 'cm-pv', subject: 'Commerce', category: 'Depreciation & Finance', name: 'Present value of annuity', latex: '\\text{PV} = R \\cdot \\frac{1 - (1 + i)^{-n}}{i}' },
  { id: 'cm-ed', subject: 'Commerce', category: 'Economics & Macro', name: 'Price elasticity of demand', latex: 'e_{p} = -\\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P}{Q}' },
  { id: 'cm-mr', subject: 'Commerce', category: 'Economics & Macro', name: 'Marginal revenue / cost', latex: '\\text{MR} = \\frac{\\Delta \\text{TR}}{\\Delta Q},\\quad \\text{MC} = \\frac{\\Delta \\text{TC}}{\\Delta Q}' },
  { id: 'cm-gdp', subject: 'Commerce', category: 'Economics & Macro', name: 'Expenditure method GDP', latex: '\\text{GDP}_{\\text{MP}} = C + I + G + (X - M)' },
  { id: 'cm-mult', subject: 'Commerce', category: 'Economics & Macro', name: 'Investment multiplier', latex: 'k = \\frac{1}{1 - \\text{MPC}} = \\frac{1}{\\text{MPS}}' },

  // ===================== GREEK ALPHABET =====================
  { id: 'g-alpha', subject: 'Greek', category: 'Lowercase Greek', name: 'alpha', latex: '\\alpha' },
  { id: 'g-beta', subject: 'Greek', category: 'Lowercase Greek', name: 'beta', latex: '\\beta' },
  { id: 'g-gamma', subject: 'Greek', category: 'Lowercase Greek', name: 'gamma', latex: '\\gamma' },
  { id: 'g-delta', subject: 'Greek', category: 'Lowercase Greek', name: 'delta', latex: '\\delta' },
  { id: 'g-eps', subject: 'Greek', category: 'Lowercase Greek', name: 'epsilon (var)', latex: '\\varepsilon' },
  { id: 'g-zeta', subject: 'Greek', category: 'Lowercase Greek', name: 'zeta', latex: '\\zeta' },
  { id: 'g-eta', subject: 'Greek', category: 'Lowercase Greek', name: 'eta', latex: '\\eta' },
  { id: 'g-theta', subject: 'Greek', category: 'Lowercase Greek', name: 'theta', latex: '\\theta' },
  { id: 'g-kappa', subject: 'Greek', category: 'Lowercase Greek', name: 'kappa', latex: '\\kappa' },
  { id: 'g-lambda', subject: 'Greek', category: 'Lowercase Greek', name: 'lambda', latex: '\\lambda' },
  { id: 'g-mu', subject: 'Greek', category: 'Lowercase Greek', name: 'mu', latex: '\\mu' },
  { id: 'g-nu', subject: 'Greek', category: 'Lowercase Greek', name: 'nu', latex: '\\nu' },
  { id: 'g-xi', subject: 'Greek', category: 'Lowercase Greek', name: 'xi', latex: '\\xi' },
  { id: 'g-pi', subject: 'Greek', category: 'Lowercase Greek', name: 'pi', latex: '\\pi' },
  { id: 'g-rho', subject: 'Greek', category: 'Lowercase Greek', name: 'rho', latex: '\\rho' },
  { id: 'g-sigma', subject: 'Greek', category: 'Lowercase Greek', name: 'sigma', latex: '\\sigma' },
  { id: 'g-tau', subject: 'Greek', category: 'Lowercase Greek', name: 'tau', latex: '\\tau' },
  { id: 'g-phi', subject: 'Greek', category: 'Lowercase Greek', name: 'phi', latex: '\\phi' },
  { id: 'g-varphi', subject: 'Greek', category: 'Lowercase Greek', name: 'phi (alt)', latex: '\\varphi' },
  { id: 'g-chi', subject: 'Greek', category: 'Lowercase Greek', name: 'chi', latex: '\\chi' },
  { id: 'g-psi', subject: 'Greek', category: 'Lowercase Greek', name: 'psi', latex: '\\psi' },
  { id: 'g-omega', subject: 'Greek', category: 'Lowercase Greek', name: 'omega', latex: '\\omega' },
  { id: 'g-Gamma', subject: 'Greek', category: 'Uppercase Greek', name: 'Gamma', latex: '\\Gamma' },
  { id: 'g-Delta', subject: 'Greek', category: 'Uppercase Greek', name: 'Delta', latex: '\\Delta' },
  { id: 'g-Theta', subject: 'Greek', category: 'Uppercase Greek', name: 'Theta', latex: '\\Theta' },
  { id: 'g-Lambda', subject: 'Greek', category: 'Uppercase Greek', name: 'Lambda', latex: '\\Lambda' },
  { id: 'g-Xi', subject: 'Greek', category: 'Uppercase Greek', name: 'Xi', latex: '\\Xi' },
  { id: 'g-Pi', subject: 'Greek', category: 'Uppercase Greek', name: 'Pi', latex: '\\Pi' },
  { id: 'g-Sigma', subject: 'Greek', category: 'Uppercase Greek', name: 'Sigma', latex: '\\Sigma' },
  { id: 'g-Phi', subject: 'Greek', category: 'Uppercase Greek', name: 'Phi', latex: '\\Phi' },
  { id: 'g-Psi', subject: 'Greek', category: 'Uppercase Greek', name: 'Psi', latex: '\\Psi' },
  { id: 'g-Omega', subject: 'Greek', category: 'Uppercase Greek', name: 'Omega', latex: '\\Omega' },
];

const QUICK_EXAMPLES: { subject: string; label: string; latex: string }[] = [
  {
    subject: 'Maths',
    label: 'Combining \\int, \\frac, and limits',
    latex: '\\int_{0}^{\\pi} \\frac{\\sin x}{1 + \\cos^{2} x}\\,dx',
  },
  {
    subject: 'Physics',
    label: 'Combining \\oint, \\vec, \\cdot, and \\varepsilon_0',
    latex: '\\oint \\vec{E} \\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\varepsilon_{0}}',
  },
  {
    subject: 'Chemistry',
    label: 'Combining \\text, subscripts, and \\rightleftharpoons',
    latex: '\\text{N}_{2} + 3\\text{H}_{2} \\rightleftharpoons 2\\text{NH}_{3}',
  },
  {
    subject: 'Commerce',
    label: 'Combining \\frac, \\Delta, and subscripts',
    latex: 'e_{p} = -\\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P}{Q}',
  },
];

interface FormulaGuideViewProps {
  stream?: StreamId;
  onToast: (msg: string) => void;
}

export function FormulaGuideView({ stream, onToast }: FormulaGuideViewProps) {
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | DictSubject>(
    stream === 'commerce' ? 'Commerce' : 'ALL',
  );
  const [query, setQuery] = useState('');
  const [sandboxLatex, setSandboxLatex] = useState(
    stream === 'commerce'
      ? 'e_{p} = -\\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P}{Q}'
      : '\\int_{a}^{b} x^{2}\\,dx',
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (stream === 'commerce') {
      setSubjectFilter('Commerce');
    }
  }, [stream]);

  const filteredSymbols = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SYMBOL_DICTIONARY.filter((item) => {
      if (subjectFilter !== 'ALL' && item.subject !== subjectFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.category} ${item.subject} ${item.latex}`
        .toLowerCase()
        .includes(q);
    });
  }, [subjectFilter, query]);

  const groupedSymbols = useMemo(() => {
    const groups: { subject: DictSubject; category: string; items: SymbolEntry[] }[] = [];
    const map = new Map<string, { subject: DictSubject; category: string; items: SymbolEntry[] }>();
    for (const item of filteredSymbols) {
      const key = `${item.subject}::${item.category}`;
      let group = map.get(key);
      if (!group) {
        group = { subject: item.subject, category: item.category, items: [] };
        map.set(key, group);
        groups.push(group);
      }
      group.items.push(item);
    }
    return groups;
  }, [filteredSymbols]);

  const copyLatex = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`Copied ${text}`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      onToast('Clipboard unavailable in this browser');
    }
  };

  const insertIntoSandbox = (latex: string) => {
    setSandboxLatex((prev) => (prev.trim() ? `${prev} ${latex}` : latex));
    onToast(`Added ${latex} to sandbox`);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          LaTeX Symbol Dictionary
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
          Look up the exact LaTeX command for Maths, Physics, Chemistry, Commerce, Economics, or Greek symbols. Click Copy to paste into your concepts, or tap + to test it in the live sandbox.
        </p>
      </div>

      {/* Concise How-to-Use Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="liquid-glass p-4 space-y-1.5">
          <div className="text-xs font-bold ui-accent-text">
            01. Inline LaTeX
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Wrap symbols in{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">$...$</code>{' '}
            inside notes, derivations, or traps.
          </p>
          <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-100 liquid-glass-inset rounded-lg px-2.5 py-1.5">
            {'Use $\\int$ or $\\Delta$ inline'}
          </code>
        </div>

        <div className="liquid-glass p-4 space-y-1.5">
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            02. Block equation
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Wrap full lines in{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">$$...$$</code>,
            or type LaTeX commands directly in the{' '}
            <span className="text-slate-900 dark:text-white font-semibold">Core formula</span> box.
          </p>
          <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-100 liquid-glass-inset rounded-lg px-2.5 py-1.5">
            {'$$\\frac{a}{b} + \\sqrt{x}$$'}
          </code>
        </div>

        <div className="liquid-glass p-4 space-y-1.5">
          <div className="text-xs font-bold text-fuchsia-700 dark:text-fuchsia-300">
            03. Grouping with braces
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Use curly braces{' '}
            <code className="font-mono font-bold text-slate-900 dark:text-white">{'{...}'}</code>{' '}
            whenever a power, subscript, or fraction has more than one character.
          </p>
          <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-100 liquid-glass-inset rounded-lg px-2.5 py-1.5">
            {'x^{2n},\\ H_{2}O,\\ e^{-\\lambda t}'}
          </code>
        </div>
      </div>

      {/* Live LaTeX Sandbox */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <FlaskConical className="w-4 h-4 ui-accent-text shrink-0" />
            <h2 className="text-base font-bold">Live LaTeX Sandbox</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSandboxLatex('')}
              className="min-h-[36px] ui-btn-secondary px-3.5 py-1 text-xs font-semibold cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => copyLatex(sandboxLatex, 'sb-latex')}
              disabled={!sandboxLatex.trim()}
              className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-primary px-4 py-1 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {copiedKey === 'sb-latex' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Copy LaTeX
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <textarea
            aria-label="LaTeX sandbox input"
            value={sandboxLatex}
            onChange={(e) => setSandboxLatex(e.target.value)}
            placeholder="Type LaTeX commands, e.g. \int_{0}^{1} \frac{1}{1+x^2}\,dx"
            className="w-full min-h-[88px] ui-input p-3.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 resize-y"
          />
          <div className="min-h-[88px] rounded-xl liquid-glass-inset p-4 flex items-center justify-center text-slate-900 dark:text-white overflow-x-auto">
            {sandboxLatex.trim() ? (
              <MathFormula latex={sandboxLatex} display className="text-base sm:text-lg" />
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Type any LaTeX command on the left or tap + on a symbol below
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Search & Subject Filter */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol name or command (e.g. integral, partial, arrow, omega, subset)..."
            aria-label="Search LaTeX symbols"
            className="w-full min-h-[44px] ui-input pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400"
          />
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 ui-segmented self-start shrink-0 overflow-x-auto"
          role="tablist"
          aria-label="Filter symbol dictionary by subject"
        >
          {(['ALL', 'Maths', 'Physics', 'Chemistry', 'Commerce', 'Greek'] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              role="tab"
              aria-selected={subjectFilter === sub}
              data-active={subjectFilter === sub}
              onClick={() => setSubjectFilter(sub)}
              className="min-h-[36px] px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sub === 'ALL' ? `All (${SYMBOL_DICTIONARY.length})` : sub}
            </button>
          ))}
        </div>
      </div>

      {/* Symbol Dictionary Groups */}
      {groupedSymbols.length === 0 ? (
        <div className="liquid-glass p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No symbols match “{query}”. Try searching for integral, arrow, fraction, vector, or alpha.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedSymbols.map((group) => (
            <section
              key={`${group.subject}-${group.category}`}
              className="liquid-glass p-5 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-slate-900/10 dark:border-white/12">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {group.category}
                </h2>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {group.subject} · {group.items.length} symbols
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {group.items.map((item) => {
                  const isCopied = copiedKey === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl liquid-glass-inset px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="min-w-[44px] h-11 px-2 rounded-lg border border-slate-900/10 bg-white/85 dark:border-white/15 dark:bg-white/10 flex items-center justify-center text-slate-950 dark:text-white shrink-0 overflow-x-auto shadow-2xs">
                          <MathFormula latex={item.latex} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </div>
                          <code className="block mt-0.5 font-mono text-[11px] font-semibold ui-accent-text truncate">
                            {item.latex}
                          </code>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => insertIntoSandbox(item.latex)}
                          title="Insert into sandbox"
                          aria-label={`Insert ${item.name} into sandbox`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-icon-btn cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => copyLatex(item.latex, item.id)}
                          title={`Copy ${item.latex}`}
                          aria-label={`Copy LaTeX for ${item.name}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-icon-btn cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* A Few Short Combining Examples (LaTeX only) */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="pb-2.5 border-b border-slate-900/10 dark:border-white/12">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Combining symbols · quick examples
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            How a few dictionary commands look when chained together in LaTeX.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {QUICK_EXAMPLES.map((ex) => {
            const exKey = `ex-${ex.subject}`;
            return (
              <div
                key={ex.subject}
                className="rounded-xl liquid-glass-inset p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span className="text-slate-900 dark:text-white font-bold">{ex.subject}</span> · {ex.label}
                  </div>
                  <div className="min-h-[48px] rounded-lg border border-slate-900/10 bg-white/85 dark:border-white/15 dark:bg-white/10 px-3 py-2 flex items-center text-slate-950 dark:text-white overflow-x-auto">
                    <MathFormula latex={ex.latex} />
                  </div>
                  <code className="block font-mono text-[11px] font-medium text-indigo-800 dark:text-indigo-200 bg-white/60 dark:bg-slate-950/50 border border-slate-900/8 dark:border-white/12 rounded-lg px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                    {ex.latex}
                  </code>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyLatex(ex.latex, exKey)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedKey === exKey ? (
                      <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                    ) : (
                      <Copy className="w-3 h-3 ui-accent-text" />
                    )}
                    Copy LaTeX
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxLatex(ex.latex);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[34px] ui-btn-tonal px-3.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    Load in sandbox
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
