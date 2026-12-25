import type {
  ExamTarget,
  MistakeCategory,
  StreamId,
  Subject,
} from '../types';

export interface StreamDefinition {
  id: StreamId;
  label: string;
  shortLabel: string;
  description: string;
  subjects: Subject[];
  exams: ExamTarget[];
  defaultExam: ExamTarget;
  chapters: string[];
  mistakeCategories: MistakeCategory[];
  formulaLabel: string;
  formulaPlaceholder: string;
  hintLabel: string;
  hintPlaceholder: string;
  referenceNavLabel: string;
  sampleNotePlaceholder: string;
  sampleConcepts: Array<{
    sub: Subject;
    ch: string;
    t: string;
    f: string;
    h: string;
  }>;
  sampleMistake: {
    sub: Subject;
    ch: string;
    cn: string;
    cat: MistakeCategory;
    what: string;
    rule: string;
  };
}

export const ALL_STREAMS: StreamId[] = [
  'class-9',
  'class-10',
  'science-pcm',
  'science-pcb',
  'science-pcmb',
  'commerce',
  'humanities',
  'general',
];

export const ALL_SUBJECTS: Subject[] = [
  'Physics',
  'Physical Chem',
  'Organic Chem',
  'Inorganic Chem',
  'Chemistry',
  'Science',
  'Maths',
  'Biology',
  'Social Science',
  'Hindi',
  'Accountancy',
  'Economics',
  'Business Studies',
  'Commercial Law',
  'Applied Maths',
  'History',
  'Political Science',
  'Geography',
  'English',
  'Quantitative Aptitude',
  'Logical Reasoning',
  'Verbal & English',
  'General Awareness',
  'Core Domain',
];

export const ALL_EXAM_TARGETS: ExamTarget[] = [
  'JEE Main',
  'JEE Advanced',
  'Both',
  'BITSAT / Engineering',
  'NEET UG',
  'IAT / IISER',
  'CA Foundation',
  'CA Intermediate',
  'CS / CMA',
  'IPM / BBA',
  'CLAT / Law',
  'CUET (Science)',
  'CUET (Biology)',
  'CUET (Commerce)',
  'CUET (Humanities)',
  'UPSC / Civil Services',
  'NDA / Defence',
  'SSC / Banking',
  'CAT / MBA',
  'Class 9 Finals',
  'Class 10 Boards',
  'Foundation (JEE/NEET)',
  'Olympiad / NTSE',
  'Class 11 Finals',
  'Class 12 Boards',
  'Other Exam',
];

export const STREAM_CONFIGS: Record<StreamId, StreamDefinition> = {
  'class-9': {
    id: 'class-9',
    label: 'Class 9 (Foundation)',
    shortLabel: 'Class 9',
    description: 'Science, Maths, Social Science, English & Hindi — Finals, Olympiads & Foundation',
    subjects: ['Science', 'Maths', 'Social Science', 'English', 'Hindi'],
    exams: ['Class 9 Finals', 'Foundation (JEE/NEET)', 'Olympiad / NTSE'],
    defaultExam: 'Class 9 Finals',
    chapters: [
      'Matter in Our Surroundings',
      'Atoms and Molecules',
      'Structure of the Atom',
      'The Fundamental Unit of Life',
      'Tissues',
      'Motion',
      'Force and Laws of Motion',
      'Gravitation',
      'Work and Energy',
      'Sound',
      'Number Systems',
      'Polynomials',
      'Coordinate Geometry',
      'Linear Equations in Two Variables',
      'Lines and Angles',
      'Triangles',
      'Quadrilaterals',
      'Circles',
      "Heron's Formula",
      'Surface Areas and Volumes',
      'Statistics',
      'The French Revolution',
      'Socialism in Europe',
      'Nazism and the Rise of Hitler',
      'India — Size and Location',
      'Physical Features of India',
      'Drainage',
      'Climate',
      'What Is Democracy?',
      'Constitutional Design',
      'Electoral Politics',
      'People as Resource',
      'Poverty as a Challenge',
      'Grammar & Writing Skills',
      'Literature & Comprehension',
      'Hindi Vyakaran & Sahitya',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Sign / unit trap',
      'Calculation slip',
      'Misread question',
      'Concept / date mix-up',
      'No derivation clarity',
    ],
    formulaLabel: 'Core formula / definition / date / rule',
    formulaPlaceholder: 'e.g. v² − u² = 2as  or  F = ma  or  French Revolution: 1789',
    hintLabel: 'Recall cue / NCERT example / memory hook',
    hintPlaceholder: 'One-line explanation, diagram clue, or key NCERT exception',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm a Class 9 student preparing for Finals / Foundation...",
    sampleConcepts: [
      {
        sub: 'Science',
        ch: 'Motion',
        t: 'Three equations of uniformly accelerated motion',
        f: 'v = u + at\ns = ut + ½at²\nv² − u² = 2as',
        h: 'Valid only when acceleration a is constant; keep direction signs consistent for upward/downward motion.',
      },
      {
        sub: 'Maths',
        ch: "Heron's Formula",
        t: 'Area of a triangle using three sides',
        f: 's = (a + b + c) / 2\nArea = √[s(s − a)(s − b)(s − c)]',
        h: 'Double-check units (cm vs m) before finding semi-perimeter s.',
      },
      {
        sub: 'Social Science',
        ch: 'The French Revolution',
        t: 'Key timeline of the French Revolution',
        f: '1789: Bastille storming · 1791: Constitution · 1793–94: Reign of Terror',
        h: 'Link each year to its turning point: Estates General → Constitutional Monarchy → Republic.',
      },
    ],
    sampleMistake: {
      sub: 'Science',
      ch: 'Gravitation',
      cn: 'Mass vs weight on the Moon',
      cat: 'Sign / unit trap',
      what: 'Divided mass (kg) by 6 instead of weight (N) when asked for mass on the Moon.',
      rule: 'Mass stays constant everywhere (kg). Weight becomes 1/6th on the Moon (W = mg, in N).',
    },
  },
  'class-10': {
    id: 'class-10',
    label: 'Class 10 (Boards)',
    shortLabel: 'Class 10',
    description: 'Science, Maths, Social Science, English & Hindi — Boards, NTSE & Foundation',
    subjects: ['Science', 'Maths', 'Social Science', 'English', 'Hindi'],
    exams: ['Class 10 Boards', 'Foundation (JEE/NEET)', 'Olympiad / NTSE'],
    defaultExam: 'Class 10 Boards',
    chapters: [
      'Chemical Reactions and Equations',
      'Acids, Bases and Salts',
      'Metals and Non-metals',
      'Carbon and its Compounds',
      'Life Processes',
      'Control and Coordination',
      'How do Organisms Reproduce?',
      'Heredity',
      'Light — Reflection and Refraction',
      'The Human Eye and the Colourful World',
      'Electricity',
      'Magnetic Effects of Electric Current',
      'Our Environment',
      'Real Numbers',
      'Polynomials',
      'Pair of Linear Equations',
      'Quadratic Equations',
      'Arithmetic Progressions',
      'Triangles',
      'Coordinate Geometry',
      'Introduction to Trigonometry',
      'Applications of Trigonometry',
      'Circles',
      'Areas Related to Circles',
      'Surface Areas and Volumes',
      'Statistics',
      'Probability',
      'Rise of Nationalism in Europe',
      'Nationalism in India',
      'Resources and Development',
      'Agriculture',
      'Power Sharing',
      'Federalism',
      'Political Parties',
      'Development',
      'Sectors of the Indian Economy',
      'Money and Credit',
      'Grammar & Writing Skills',
      'Literature & Comprehension',
      'Hindi Vyakaran & Sahitya',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Sign / unit trap',
      'Calculation slip',
      'Misread question',
      'Concept / date mix-up',
      'No derivation clarity',
    ],
    formulaLabel: 'Core formula / chemical equation / date / rule',
    formulaPlaceholder: 'e.g. 1/f = 1/v − 1/u  or  P = V²/R  or  Dandi March: 1930',
    hintLabel: 'Board recall cue / sign convention / diagram hook',
    hintPlaceholder: 'Quick memory cue, balanced equation tip, or NCERT keyword',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm a Class 10 student preparing for Board exams...",
    sampleConcepts: [
      {
        sub: 'Science',
        ch: 'Light — Reflection and Refraction',
        t: 'Mirror formula vs Lens formula',
        f: 'Mirror: 1/f = 1/v + 1/u  ;  m = −v/u\nLens:   1/f = 1/v − 1/u  ;  m = v/u',
        h: 'Object distance u is always negative. Concave mirror/lens: f < 0. Convex mirror/lens: f > 0.',
      },
      {
        sub: 'Maths',
        ch: 'Quadratic Equations',
        t: 'Quadratic formula & discriminant nature of roots',
        f: 'x = (−b ± √D) / 2a  ;  D = b² − 4ac\nD > 0: real & distinct · D = 0: equal · D < 0: no real roots',
        h: 'Compute D first before taking the square root; watch the minus sign on b.',
      },
      {
        sub: 'Social Science',
        ch: 'Nationalism in India',
        t: 'Non-Cooperation vs Civil Disobedience anchors',
        f: '1920: Non-Cooperation · 1922: Chauri Chaura · 1930: Dandi March (Salt Satyagraha)',
        h: 'Non-Cooperation refused cooperation; Civil Disobedience deliberately broke colonial laws like the salt tax.',
      },
    ],
    sampleMistake: {
      sub: 'Science',
      ch: 'Light — Reflection and Refraction',
      cn: 'Focal length sign in concave vs convex mirror',
      cat: 'Sign / unit trap',
      what: 'Used positive focal length for a concave mirror in 1/f = 1/v + 1/u.',
      rule: 'In New Cartesian sign convention: concave = −ve f, convex = +ve f, and u is always −ve.',
    },
  },
  'science-pcm': {
    id: 'science-pcm',
    label: 'Science (PCM · Maths)',
    shortLabel: 'Science PCM',
    description: 'Physics, Chemistry & Mathematics — JEE, BITSAT, CUET & Boards',
    subjects: ['Physics', 'Physical Chem', 'Organic Chem', 'Inorganic Chem', 'Maths'],
    exams: [
      'JEE Main',
      'JEE Advanced',
      'Both',
      'BITSAT / Engineering',
      'CUET (Science)',
      'Class 11 Finals',
      'Class 12 Boards',
    ],
    defaultExam: 'JEE Main',
    chapters: [
      'Thermodynamics',
      'Electrostatics',
      'Kinematics',
      'Laws of Motion',
      'Rotational Motion',
      'SHM',
      'Waves',
      'Current Electricity',
      'EMI',
      'Ray Optics',
      'Modern Physics',
      'Mole Concept',
      'Chemical Equilibrium',
      'Electrochemistry',
      'Kinetics',
      'GOC',
      'Hydrocarbons',
      'Carbonyl Compounds',
      'Chemical Bonding',
      'Coordination Compounds',
      'p-Block',
      'Quadratics',
      'Complex Numbers',
      'Sequences & Series',
      'P&C',
      'Binomial',
      'Matrices',
      'Straight Lines',
      'Circles',
      'Conics',
      'Limits & Derivatives',
      'Definite Integration',
      'Differential Equations',
      'Vectors & 3D',
      'Probability',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Sign / unit trap',
      'Calculation slip',
      'Misread question',
      'No derivation clarity',
    ],
    formulaLabel: 'Core formula / equation',
    formulaPlaceholder: 'e.g. ΔQ = ΔU + ΔW or \\int_a^b f(x)\\,dx',
    hintLabel: 'Derivation intuition / recall cue',
    hintPlaceholder: 'Root law or 1-line derivation trigger so you can rebuild it cold',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm preparing for JEE 2027 in Class 12 PCM...",
    sampleConcepts: [
      {
        sub: 'Physics',
        ch: 'Thermodynamics',
        t: 'First Law & polytropic heat capacity',
        f: 'ΔQ = ΔU + ΔW ; ΔU = nCvΔT\nC = Cv + R/(1−x)  for PV^x = const',
        h: 'nC dT = nCv dT + P dV, and P dV = −nR dT/(x−1) from PV^x = K and PV = nRT.',
      },
      {
        sub: 'Physics',
        ch: 'Electrostatics',
        t: 'Field of a uniformly charged solid sphere',
        f: 'E_in = kQr/R³  (r < R)\nE_out = kQ/r²  (r ≥ R)',
        h: 'Gauss law with q_enc = Q(r/R)³.',
      },
    ],
    sampleMistake: {
      sub: 'Physics',
      ch: 'Thermodynamics',
      cn: 'Carnot efficiency',
      cat: 'Sign / unit trap',
      what: 'Used °C in η = 1 − T₂/T₁; mixed Physics ΔW = +PΔV with Chemistry ΔW = −PΔV.',
      rule: 'Convert °C → K first. Physics: work BY gas is +ve. Chemistry: work ON gas is +ve.',
    },
  },
  'science-pcb': {
    id: 'science-pcb',
    label: 'Science (PCB · Biology)',
    shortLabel: 'Science PCB',
    description: 'Biology, Physics & Chemistry — NEET UG, CUET & Boards',
    subjects: ['Biology', 'Physics', 'Physical Chem', 'Organic Chem', 'Inorganic Chem'],
    exams: ['NEET UG', 'CUET (Biology)', 'Class 11 Finals', 'Class 12 Boards'],
    defaultExam: 'NEET UG',
    chapters: [
      'Cell: The Unit of Life',
      'Biomolecules',
      'Cell Cycle & Division',
      'Photosynthesis',
      'Respiration in Plants',
      'Human Physiology',
      'Neural Control & Coordination',
      'Principles of Inheritance',
      'Molecular Basis of Inheritance',
      'Evolution',
      'Biotechnology Principles',
      'Ecology & Ecosystem',
      'Kinematics',
      'Electrostatics',
      'Current Electricity',
      'Ray Optics',
      'Modern Physics',
      'Thermodynamics',
      'Chemical Equilibrium',
      'Electrochemistry',
      'GOC',
      'Carbonyl Compounds',
      'Coordination Compounds',
      'p-Block',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Sign / unit trap',
      'Calculation slip',
      'Misread question',
      'Concept / date mix-up',
      'No derivation clarity',
    ],
    formulaLabel: 'Core formula / NCERT pathway / rule',
    formulaPlaceholder: 'e.g. p² + 2pq + q² = 1  or  C₄ pathway bundle sheath steps',
    hintLabel: 'Mechanism / NCERT diagram cue',
    hintPlaceholder: 'Key exception, enzyme, or visual cue from NCERT',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm preparing for NEET UG in Class 12 PCB...",
    sampleConcepts: [
      {
        sub: 'Biology',
        ch: 'Evolution',
        t: 'Hardy-Weinberg equilibrium principle',
        f: 'p + q = 1  ;  p² + 2pq + q² = 1',
        h: 'p² = homozygous dominant, 2pq = heterozygotes, q² = homozygous recessive. Holds only with no mutation, migration, selection, or drift.',
      },
      {
        sub: 'Physics',
        ch: 'Ray Optics',
        t: 'Lens maker formula in a medium',
        f: '1/f = (μ₂/μ₁ − 1)(1/R₁ − 1/R₂)',
        h: 'Check surrounding refractive index μ₁; if μ₁ > μ₂, a convex lens behaves as diverging.',
      },
    ],
    sampleMistake: {
      sub: 'Biology',
      ch: 'Molecular Basis of Inheritance',
      cn: 'Template vs coding strand',
      cat: 'Misread question',
      what: 'Copied mRNA directly from the 3′→5′ template strand instead of taking its complement.',
      rule: 'mRNA has the same 5′→3′ sequence as the coding strand (with U replacing T).',
    },
  },
  'science-pcmb': {
    id: 'science-pcmb',
    label: 'Science (PCMB · Maths + Bio)',
    shortLabel: 'Science PCMB',
    description: 'Physics, Chemistry, Maths & Biology — JEE, NEET, IISER & Boards',
    subjects: ['Physics', 'Chemistry', 'Maths', 'Biology', 'English'],
    exams: [
      'JEE Main',
      'NEET UG',
      'IAT / IISER',
      'CUET (Science)',
      'Class 11 Finals',
      'Class 12 Boards',
    ],
    defaultExam: 'Class 12 Boards',
    chapters: [
      'Thermodynamics',
      'Electrostatics',
      'Current Electricity',
      'Ray Optics',
      'Modern Physics',
      'Chemical Equilibrium',
      'Electrochemistry',
      'Organic Mechanisms',
      'Coordination Compounds',
      'Calculus',
      'Matrices & Determinants',
      'Vectors & 3D',
      'Probability',
      'Genetics & Inheritance',
      'Human Physiology',
      'Biotechnology',
      'Ecology',
      'Reading & Writing Skills',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Sign / unit trap',
      'Calculation slip',
      'Misread question',
      'No derivation clarity',
      'Concept / date mix-up',
    ],
    formulaLabel: 'Core formula / pathway / rule',
    formulaPlaceholder: 'e.g. E = −dV/dr  or  p² + 2pq + q² = 1',
    hintLabel: 'Derivation / diagram recall cue',
    hintPlaceholder: 'One-line root law, mechanism, or visual trigger',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm in Class 12 PCMB preparing for Boards & entrance exams...",
    sampleConcepts: [
      {
        sub: 'Physics',
        ch: 'Current Electricity',
        t: 'Wheatstone bridge balance condition',
        f: 'P / Q = R / S  ⇒  I_galvanometer = 0',
        h: 'No current flows across the bridge when the diagonal resistance products match (PS = QR).',
      },
      {
        sub: 'Biology',
        ch: 'Genetics & Inheritance',
        t: 'Dihybrid test cross phenotypic ratio',
        f: 'AaBb × aabb  ⇒  1 : 1 : 1 : 1',
        h: 'Four equal gamete types (AB, Ab, aB, ab) cross with single ab gamete if genes assort independently.',
      },
    ],
    sampleMistake: {
      sub: 'Chemistry',
      ch: 'Electrochemistry',
      cn: 'Nernst equation log base',
      cat: 'Calculation slip',
      what: 'Used 0.0591/n with natural log ln(Q) instead of log₁₀(Q).',
      rule: 'At 298 K: E = E° − (0.0591/n) log₁₀(Q). Factor 2.303 is already inside 0.0591.',
    },
  },
  commerce: {
    id: 'commerce',
    label: 'Commerce',
    shortLabel: 'Commerce',
    description: 'Accountancy, Economics, Business Studies, Law & Applied Maths — CA, CS/CMA, CUET & Boards',
    subjects: [
      'Accountancy',
      'Economics',
      'Business Studies',
      'Commercial Law',
      'Applied Maths',
    ],
    exams: [
      'CA Foundation',
      'CA Intermediate',
      'CS / CMA',
      'IPM / BBA',
      'CUET (Commerce)',
      'Class 11 Finals',
      'Class 12 Boards',
    ],
    defaultExam: 'CA Foundation',
    chapters: [
      'Accounting Principles & BRS',
      'Depreciation & Provisions',
      'Bills of Exchange',
      'Partnership Accounts & Goodwill',
      'Admission & Retirement of Partner',
      'Company Accounts — Shares',
      'Debentures & Redemption',
      'Financial Statement Ratios',
      'Cash Flow Statement',
      'Demand & Elasticity',
      'Consumer Equilibrium',
      'Production & Cost Curves',
      'Market Forms & Equilibrium',
      'National Income Accounting',
      'Money & Banking',
      'Government Budget & BoP',
      'Principles of Management',
      'Financial Management & Markets',
      'Marketing Mix',
      'Indian Contract Act, 1872',
      'Sale of Goods Act, 1930',
      'Indian Partnership Act, 1932',
      'Companies Act, 2013',
      'Time Value of Money',
      'Matrices & Calculus',
      'Statistics & Probability',
    ],
    mistakeCategories: [
      'Rule / section forgotten',
      'Format / journal trap',
      'Calculation slip',
      'Misread question',
      'Formula forgotten',
      'Sign / unit trap',
    ],
    formulaLabel: 'Accounting formula / Law section / Rule',
    formulaPlaceholder: 'e.g. Goodwill = Super Profit × No. of Years Purchase  or  Sec. 10 ICA 1872',
    hintLabel: 'Journal entry / Case logic / Recall cue',
    hintPlaceholder: 'Debit-credit logic, adjustment effect, or landmark case name',
    referenceNavLabel: 'Formula & Rules Guide',
    sampleNotePlaceholder: "Hi, I'm a Commerce student preparing for CA Foundation / Class 12 Boards...",
    sampleConcepts: [
      {
        sub: 'Accountancy',
        ch: 'Partnership Accounts & Goodwill',
        t: 'Super Profit Method of Goodwill Valuation',
        f: 'Normal Profit = Capital Employed × NRR / 100\nSuper Profit = Average Profit − Normal Profit\nGoodwill = Super Profit × Years of Purchase',
        h: 'Adjust abnormal gains (−) and abnormal losses (+) before computing maintainable Average Profit.',
      },
      {
        sub: 'Economics',
        ch: 'Demand & Elasticity',
        t: 'Price Elasticity of Demand (Percentage & Arc)',
        f: 'e_p = − (ΔQ / ΔP) × (P / Q)\nTotal Expenditure rises when P falls iff e_p > 1',
        h: 'Negative sign reflects inverse price–quantity relation; compare |e_p| against 1 for elastic vs inelastic.',
      },
      {
        sub: 'Commercial Law',
        ch: 'Indian Contract Act, 1872',
        t: 'Offer vs Invitation to Offer (Sec. 2(a))',
        f: 'Offer + Acceptance = Agreement\nInvitation to Offer → Invites others to make an offer',
        h: 'Price tags, menus, and prospectuses are invitations to offer (Pharmaceutical Society v. Boots; Harvey v. Facey).',
      },
    ],
    sampleMistake: {
      sub: 'Accountancy',
      ch: 'Depreciation & Provisions',
      cn: 'WDV vs SLM on part-year asset purchase',
      cat: 'Format / journal trap',
      what: 'Charged full-year depreciation on machinery purchased on 1st October instead of 6 months.',
      rule: 'Always check the exact date of purchase/sale and multiply by (months used / 12) unless stated "irrespective of period".',
    },
  },
  humanities: {
    id: 'humanities',
    label: 'Humanities / Arts',
    shortLabel: 'Humanities',
    description: 'History, Political Science, Geography, Economics & English — CLAT, CUET, UPSC & Boards',
    subjects: ['History', 'Political Science', 'Geography', 'Economics', 'English'],
    exams: [
      'CLAT / Law',
      'CUET (Humanities)',
      'UPSC / Civil Services',
      'Class 11 Finals',
      'Class 12 Boards',
    ],
    defaultExam: 'CLAT / Law',
    chapters: [
      'Harappan & Ancient India',
      'Bhakti & Sufi Traditions',
      'Colonialism & 1857 Revolt',
      'National Movement (1915–1947)',
      'Framing the Constitution',
      'Fundamental Rights & DPSP',
      'Parliament & Judiciary',
      'International Relations',
      'Indian Politics Since Independence',
      'Geomorphology & Climate',
      'Indian Monsoon & Drainage',
      'Human Geography & Resources',
      'Macroeconomics & Development',
      'Indian Economy (1950–1991)',
      'Legal Reasoning & Torts',
      'Reading Comprehension & Critical Reasoning',
    ],
    mistakeCategories: [
      'Concept / date mix-up',
      'Rule / section forgotten',
      'Misread question',
      'Formula forgotten',
      'Calculation slip',
    ],
    formulaLabel: 'Core framework / Article / Date / Rule',
    formulaPlaceholder: 'e.g. Art. 14 (Equality) · Art. 19 (Freedoms) · Art. 21 (Life & Liberty)',
    hintLabel: 'Cause-effect / Case / Chronology cue',
    hintPlaceholder: 'Landmark judgment, timeline anchor, or 3-point answer structure',
    referenceNavLabel: 'Quick Reference Guide',
    sampleNotePlaceholder: "Hi, I'm a Humanities student preparing for CLAT / CUET / Boards...",
    sampleConcepts: [
      {
        sub: 'Political Science',
        ch: 'Fundamental Rights & DPSP',
        t: 'Golden Triangle of the Indian Constitution',
        f: 'Article 14 (Equality) + Article 19 (Six Freedoms) + Article 21 (Life & Personal Liberty)',
        h: 'Maneka Gandhi v. Union of India (1978): procedure established by law must be fair, just, and reasonable.',
      },
      {
        sub: 'History',
        ch: 'National Movement (1915–1947)',
        t: 'Non-Cooperation Movement timeline',
        f: 'Launched: Aug 1920 · Nagpur Session: Dec 1920 · Chauri Chaura withdrawal: Feb 1922',
        h: 'Triggered by Rowlatt Act, Jallianwala Bagh (1919), and Khilafat issue; suspended after Chauri Chaura violence.',
      },
    ],
    sampleMistake: {
      sub: 'Political Science',
      ch: 'Fundamental Rights & DPSP',
      cn: '42nd vs 44th Constitutional Amendment',
      cat: 'Concept / date mix-up',
      what: 'Attributed removal of Right to Property (Art. 31 → Art. 300A) to the 42nd Amendment instead of the 44th.',
      rule: '42nd (1976) = Mini Constitution (Socialist, Secular, Fundamental Duties). 44th (1978) = Property moved to Art. 300A.',
    },
  },
  general: {
    id: 'general',
    label: 'Other / Competitive',
    shortLabel: 'General / Other',
    description: 'Aptitude, Reasoning, English, GK & Domain — NDA, SSC/Banking, CAT, Boards & Other',
    subjects: [
      'Quantitative Aptitude',
      'Logical Reasoning',
      'Verbal & English',
      'General Awareness',
      'Core Domain',
    ],
    exams: [
      'NDA / Defence',
      'SSC / Banking',
      'CAT / MBA',
      'Class 11 Finals',
      'Class 12 Boards',
      'Other Exam',
    ],
    defaultExam: 'Class 12 Boards',
    chapters: [
      'Percentages & Profit-Loss',
      'Ratio, Proportion & Mixtures',
      'Time, Speed & Distance',
      'Number System',
      'Algebra & Geometry',
      'Syllogisms & Seating Arrangement',
      'Blood Relations & Coding',
      'Data Interpretation',
      'Grammar & Error Spotting',
      'Reading Comprehension',
      'Polity & Constitution',
      'Static GK & Current Affairs',
      'Core Syllabus Topic',
    ],
    mistakeCategories: [
      'Formula forgotten',
      'Calculation slip',
      'Misread question',
      'Concept / date mix-up',
      'Sign / unit trap',
    ],
    formulaLabel: 'Core shortcut / formula / rule',
    formulaPlaceholder: 'e.g. Successive change = a + b + ab/100',
    hintLabel: 'Pattern / elimination cue',
    hintPlaceholder: 'Quick check or example that locks the rule into memory',
    referenceNavLabel: 'Formula Guide',
    sampleNotePlaceholder: "Hi, I'm preparing for my upcoming exams...",
    sampleConcepts: [
      {
        sub: 'Quantitative Aptitude',
        ch: 'Percentages & Profit-Loss',
        t: 'Successive percentage change formula',
        f: 'Net % change = a + b + (a × b) / 100',
        h: 'Use negative sign for decreases/discounts; e.g. +20% then −20% always yields −4% net loss.',
      },
      {
        sub: 'Logical Reasoning',
        ch: 'Syllogisms & Seating Arrangement',
        t: 'Either–Or complementary pair rules',
        f: 'Both conclusions individually false + same subject/predicate + (Some + No) or (Some + Some not)',
        h: 'Check Venn diagram overlap before declaring Either–Or; "All + No" is NOT a complementary pair.',
      },
    ],
    sampleMistake: {
      sub: 'Quantitative Aptitude',
      ch: 'Time, Speed & Distance',
      cn: 'Average speed for equal distances',
      cat: 'Formula forgotten',
      what: 'Took arithmetic mean (v₁ + v₂)/2 instead of harmonic mean for equal-distance round trip.',
      rule: 'Equal distances → 2v₁v₂ / (v₁ + v₂). Equal times → (v₁ + v₂) / 2.',
    },
  },
};

export const SUBJECT_COLOR_PALETTE: Record<Subject, string> = {
  Physics: '#6366f1',
  'Physical Chem': '#8b5cf6',
  'Organic Chem': '#f59e0b',
  'Inorganic Chem': '#14b8a6',
  Chemistry: '#8b5cf6',
  Science: '#0ea5e9',
  Maths: '#ec4899',
  Biology: '#10b981',
  'Social Science': '#d97706',
  Hindi: '#f43f5e',
  Accountancy: '#4f46e5',
  Economics: '#0ea5e9',
  'Business Studies': '#f59e0b',
  'Commercial Law': '#a855f7',
  'Applied Maths': '#ec4899',
  History: '#d97706',
  'Political Science': '#6366f1',
  Geography: '#10b981',
  English: '#06b6d4',
  'Quantitative Aptitude': '#6366f1',
  'Logical Reasoning': '#8b5cf6',
  'Verbal & English': '#0ea5e9',
  'General Awareness': '#f59e0b',
  'Core Domain': '#10b981',
};

export const SUBJECT_SHORT_LABELS: Record<Subject, string> = {
  Physics: 'Phy',
  'Physical Chem': 'P.Chem',
  'Organic Chem': 'O.Chem',
  'Inorganic Chem': 'I.Chem',
  Chemistry: 'Chem',
  Science: 'Sci',
  Maths: 'Maths',
  Biology: 'Bio',
  'Social Science': 'SST',
  Hindi: 'Hindi',
  Accountancy: 'Accts',
  Economics: 'Econ',
  'Business Studies': 'BST',
  'Commercial Law': 'Law',
  'Applied Maths': 'App.M',
  History: 'Hist',
  'Political Science': 'Pol Sci',
  Geography: 'Geog',
  English: 'Eng',
  'Quantitative Aptitude': 'Quant',
  'Logical Reasoning': 'LR',
  'Verbal & English': 'Verbal',
  'General Awareness': 'GA',
  'Core Domain': 'Core',
};

export function isValidStreamId(val: unknown): val is StreamId {
  return typeof val === 'string' && ALL_STREAMS.includes(val as StreamId);
}

export function isValidSubject(val: unknown): val is Subject {
  return typeof val === 'string' && ALL_SUBJECTS.includes(val as Subject);
}

export function isValidExamTarget(val: unknown): val is ExamTarget {
  return typeof val === 'string' && ALL_EXAM_TARGETS.includes(val as ExamTarget);
}

export function getStreamConfig(stream: StreamId | undefined | null): StreamDefinition {
  if (stream && isValidStreamId(stream)) {
    return STREAM_CONFIGS[stream];
  }
  return STREAM_CONFIGS['science-pcm'];
}

export function getExamsForStream(stream: StreamId): ExamTarget[] {
  return getStreamConfig(stream).exams;
}

export function getSubjectsForStream(stream: StreamId): Subject[] {
  return getStreamConfig(stream).subjects;
}

export function getEffectiveSubjects(
  stream: StreamId,
  existingSubjects?: Array<Subject | string | undefined>,
): Subject[] {
  const base = [...getSubjectsForStream(stream)];
  if (existingSubjects) {
    for (const s of existingSubjects) {
      if (isValidSubject(s) && !base.includes(s)) {
        base.push(s);
      }
    }
  }
  return base;
}

export function coerceExamForStream(stream: StreamId, exam: unknown): ExamTarget {
  const cfg = getStreamConfig(stream);
  if (isValidExamTarget(exam) && cfg.exams.includes(exam)) {
    return exam;
  }
  return cfg.defaultExam;
}

export function inferStreamFromExam(exam: unknown): StreamId {
  if (!isValidExamTarget(exam)) return 'science-pcm';
  if (exam === 'Class 9 Finals') return 'class-9';
  if (exam === 'Class 10 Boards' || exam === 'Foundation (JEE/NEET)' || exam === 'Olympiad / NTSE') {
    return 'class-10';
  }
  if (exam === 'NEET UG' || exam === 'CUET (Biology)') return 'science-pcb';
  if (exam === 'IAT / IISER') return 'science-pcmb';
  if (
    exam === 'CA Foundation' ||
    exam === 'CA Intermediate' ||
    exam === 'CS / CMA' ||
    exam === 'IPM / BBA' ||
    exam === 'CUET (Commerce)'
  ) {
    return 'commerce';
  }
  if (
    exam === 'CLAT / Law' ||
    exam === 'CUET (Humanities)' ||
    exam === 'UPSC / Civil Services'
  ) {
    return 'humanities';
  }
  if (
    exam === 'NDA / Defence' ||
    exam === 'SSC / Banking' ||
    exam === 'CAT / MBA' ||
    exam === 'Other Exam'
  ) {
    return 'general';
  }
  return 'science-pcm';
}

export function formatExamLabel(exam: ExamTarget): string {
  if (exam === 'Both') return 'JEE Main & Adv';
  return exam;
}

export function getBrandPrefix(stream: StreamId, exam: ExamTarget): string {
  switch (exam) {
    case 'JEE Main':
    case 'JEE Advanced':
    case 'Both':
      return 'JEE';
    case 'BITSAT / Engineering':
      return 'BITSAT';
    case 'NEET UG':
      return 'NEET';
    case 'IAT / IISER':
      return 'IISER';
    case 'CA Foundation':
    case 'CA Intermediate':
      return 'CA';
    case 'CS / CMA':
      return 'CS/CMA';
    case 'IPM / BBA':
      return 'IPM';
    case 'CLAT / Law':
      return 'CLAT';
    case 'CUET (Science)':
    case 'CUET (Biology)':
    case 'CUET (Commerce)':
    case 'CUET (Humanities)':
      return 'CUET';
    case 'UPSC / Civil Services':
      return 'UPSC';
    case 'NDA / Defence':
      return 'NDA';
    case 'SSC / Banking':
      return 'SSC';
    case 'CAT / MBA':
      return 'CAT';
    case 'Class 9 Finals':
      return '9th';
    case 'Class 10 Boards':
      return '10th';
    case 'Foundation (JEE/NEET)':
      return 'Foundation';
    case 'Olympiad / NTSE':
      return 'Olympiad';
    case 'Class 11 Finals':
      return '11th';
    case 'Class 12 Boards':
      return '12th';
    default:
      if (stream === 'class-9') return '9th';
      if (stream === 'class-10') return '10th';
      if (stream === 'commerce') return 'Commerce';
      if (stream === 'humanities') return 'Arts';
      if (stream === 'science-pcb') return 'Bio';
      if (stream === 'science-pcmb') return 'PCMB';
      return 'Study';
  }
}

export interface ExamMarkingMeta {
  title: string;
  positive: number;
  negative: number;
  schemeLabel: string;
  description: string;
}

export function getExamMarkingMeta(stream: StreamId, exam: ExamTarget): ExamMarkingMeta {
  const displayExam = formatExamLabel(exam);
  switch (exam) {
    case 'JEE Main':
    case 'JEE Advanced':
    case 'Both':
      return {
        title: `${displayExam} mixed quiz`,
        positive: 4,
        negative: 1,
        schemeLabel: '+4 correct, −1 wrong',
        description: `Generates 5 interleaved MCQs calibrated to your logged concepts and active traps with +4 / −1 marking and step-by-step solutions.`,
      };
    case 'NEET UG':
      return {
        title: 'NEET UG mixed quiz',
        positive: 4,
        negative: 1,
        schemeLabel: '+4 correct, −1 wrong',
        description: `Generates 5 NCERT-aligned Biology, Physics, and Chemistry MCQs targeting your weak spots with +4 / −1 NEET marking.`,
      };
    case 'BITSAT / Engineering':
    case 'CAT / MBA':
      return {
        title: `${displayExam} mixed quiz`,
        positive: 3,
        negative: 1,
        schemeLabel: '+3 correct, −1 wrong',
        description: `Generates 5 speed-calibrated MCQs from your logged concepts and active traps with +3 / −1 marking.`,
      };
    case 'CUET (Science)':
    case 'CUET (Biology)':
    case 'CUET (Commerce)':
    case 'CUET (Humanities)':
      return {
        title: `${displayExam} mixed quiz`,
        positive: 5,
        negative: 1,
        schemeLabel: '+5 correct, −1 wrong',
        description: `Generates 5 domain-specific MCQs calibrated to your ${getStreamConfig(stream).shortLabel} topics with +5 / −1 CUET marking.`,
      };
    case 'CA Foundation':
    case 'CA Intermediate':
    case 'CS / CMA':
      return {
        title: `${displayExam} mixed quiz`,
        positive: 1,
        negative: 0.25,
        schemeLabel: '+1 correct, −0.25 wrong',
        description: `Generates 5 case-based Commerce MCQs across Accounting, Economics, and Law with ICAI-style +1 / −0.25 marking and crisp rule breakdowns.`,
      };
    case 'CLAT / Law':
    case 'SSC / Banking':
      return {
        title: `${displayExam} mixed quiz`,
        positive: 1,
        negative: 0.25,
        schemeLabel: '+1 correct, −0.25 wrong',
        description: `Generates 5 exam-calibrated MCQs targeting your logged concepts and traps with +1 / −0.25 marking.`,
      };
    case 'Foundation (JEE/NEET)':
      return {
        title: `Foundation (${getStreamConfig(stream).shortLabel}) quiz`,
        positive: 4,
        negative: 1,
        schemeLabel: '+4 correct, −1 wrong',
        description: `Generates 5 Foundation-level concept & application MCQs across your ${getStreamConfig(stream).shortLabel} subjects with +4 / −1 marking.`,
      };
    case 'Class 9 Finals':
    case 'Class 10 Boards':
    case 'Olympiad / NTSE':
    case 'Class 11 Finals':
    case 'Class 12 Boards':
      return {
        title: `${displayExam} (${getStreamConfig(stream).shortLabel}) quiz`,
        positive: 1,
        negative: 0,
        schemeLabel: '+1 per question, no negative marking',
        description: `Generates 5 Board-style conceptual & application MCQs across your ${getStreamConfig(stream).shortLabel} subjects with zero negative marking.`,
      };
    default:
      return {
        title: `${displayExam} mixed quiz`,
        positive: 4,
        negative: 1,
        schemeLabel: '+4 correct, −1 wrong',
        description: `Generates 5 interleaved MCQs calibrated to your ${getStreamConfig(stream).shortLabel} concepts and active traps.`,
      };
  }
}

export function isJeeExamTarget(examTarget?: ExamTarget): boolean {
  return (
    examTarget === 'JEE Main' ||
    examTarget === 'JEE Advanced' ||
    examTarget === 'Both'
  );
}
