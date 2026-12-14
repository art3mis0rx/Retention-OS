import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const STREAM_LABELS: Record<string, string> = {
  'science-pcm': 'Science (PCM — Physics, Chemistry, Mathematics)',
  'science-pcb': 'Science (PCB — Biology, Physics, Chemistry)',
  'science-pcmb': 'Science (PCMB — Physics, Chemistry, Mathematics, Biology)',
  commerce: 'Commerce (Accountancy, Economics, Business Studies, Commercial Law, Applied Maths)',
  humanities: 'Humanities / Arts (History, Political Science, Geography, Economics, English)',
  general: 'Competitive / General Studies (Quantitative Aptitude, Logical Reasoning, Verbal & English, General Awareness)',
};

function sanitizeShortText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen) || fallback;
}

function createStudentAiClient(rawApiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: rawApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/quiz', async (req, res) => {
    try {
      // Strictly require each student's own personal Gemini API key
      const rawKeyHeader = req.header('x-gemini-api-key');
      const studentApiKey = typeof rawKeyHeader === 'string' ? rawKeyHeader.trim() : '';

      if (!studentApiKey || studentApiKey.length < 20 || studentApiKey.length > 200 || /\s/.test(studentApiKey)) {
        return res.status(401).json({
          code: 'MISSING_USER_API_KEY',
          error: 'Please add your personal Gemini API key in Settings before generating an AI quiz.',
        });
      }

      const {
        concepts = [],
        traps = [],
        stream = 'science-pcm',
        examTarget = 'JEE Main',
        subjects = [],
      } = req.body ?? {};

      const safeStreamId =
        typeof stream === 'string' && stream in STREAM_LABELS ? stream : 'science-pcm';
      const streamLabel = STREAM_LABELS[safeStreamId];
      const safeExam = sanitizeShortText(examTarget, 60, 'JEE Main');
      const displayExam = safeExam === 'Both' ? 'JEE Main & Advanced' : safeExam;

      const safeSubjects = Array.isArray(subjects)
        ? subjects
            .map((s) => sanitizeShortText(s, 40))
            .filter(Boolean)
            .slice(0, 8)
        : ['Physics', 'Physical Chem', 'Organic Chem', 'Inorganic Chem', 'Maths'];
      const subjectListStr =
        safeSubjects.length > 0
          ? safeSubjects.join(', ')
          : 'Physics, Physical Chem, Organic Chem, Inorganic Chem, Maths';

      const safeConcepts = Array.isArray(concepts)
        ? concepts.slice(0, 12).map((c) => ({
            sub: sanitizeShortText(c?.sub, 40),
            ch: sanitizeShortText(c?.ch, 80),
            t: sanitizeShortText(c?.t, 120),
          }))
        : [];
      const safeTraps = Array.isArray(traps)
        ? traps.slice(0, 8).map((t) => ({
            ch: sanitizeShortText(t?.ch, 80),
            trap: sanitizeShortText(t?.trap, 180),
          }))
        : [];

      const ai = createStudentAiClient(studentApiKey);

      const prompt = `You are an elite ${displayExam} examiner and professor for the ${streamLabel} stream.
Write exactly 5 original multiple-choice questions mixing different chapters so consecutive questions differ (interleaving).
Allowed subjects for this student: ${subjectListStr}
Student's logged concepts: ${JSON.stringify(safeConcepts)}
Student's active traps to exploit: ${JSON.stringify(safeTraps)}

Requirements:
- Tailor every question strictly to the ${displayExam} syllabus and ${streamLabel} stream.
- Every "subject" value MUST be chosen from: ${subjectListStr}.
- If the student's concepts/traps list is small or empty, draw high-yield ${displayExam} problems across ${subjectListStr}.
- Distractors must reflect realistic student mistakes (e.g., formula mix-ups, sign/unit slips, journal/accounting adjustment traps, section/article confusion, or misreading conditions).
- Use clean Unicode symbols when writing formulas or numbers (e.g. Δ, θ, π, √, ², ³, →, ≠, ≤, ≥, ₹, %) — NO LaTeX backslashes and NO dollar signs ($).
- Each question must have exactly 4 concise options in "opts", and "ans" must be the 0-based index (0, 1, 2, or 3).
- "sol" must give a crisp step-by-step explanation starting from the core formula, rule, or principle.
- "trap" must name the exact trap or distractor logic students fall into.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subject: {
                  type: Type.STRING,
                  description: `One of: ${subjectListStr}`,
                },
                chapter: {
                  type: Type.STRING,
                  description: `Specific ${displayExam} chapter or topic name`,
                },
                q: {
                  type: Type.STRING,
                  description: `Full ${displayExam}-level question text using clean Unicode`,
                },
                opts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exactly 4 answer choices',
                },
                ans: {
                  type: Type.INTEGER,
                  description: '0-based index of the correct choice (0 to 3)',
                },
                sol: {
                  type: Type.STRING,
                  description: 'Step-by-step solution starting from the root formula, rule, or concept',
                },
                trap: {
                  type: Type.STRING,
                  description: 'Common trap or distractor pitfall exploited by the choices',
                },
              },
              required: ['subject', 'chapter', 'q', 'opts', 'ans', 'sol', 'trap'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(502).json({ error: 'Quiz model returned an empty set. Please try again.' });
      }

      const fallbackSubject = safeSubjects[0] || 'Core Domain';
      const questions = parsed.slice(0, 5).map((item) => ({
        subject: String(item.subject || fallbackSubject),
        chapter: String(item.chapter || 'General'),
        q: String(item.q || ''),
        opts: Array.isArray(item.opts) ? item.opts.slice(0, 4).map(String) : ['A', 'B', 'C', 'D'],
        ans: typeof item.ans === 'number' && item.ans >= 0 && item.ans <= 3 ? item.ans : 0,
        sol: String(item.sol || ''),
        trap: String(item.trap || ''),
      }));

      return res.json({ questions });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate quiz';
      // Log only error class/status without ever logging request headers or API keys
      console.error('Quiz generation error:', message.slice(0, 200));
      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('API key not valid') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403')
      ) {
        return res.status(401).json({
          code: 'INVALID_USER_API_KEY',
          error: 'Your personal Gemini API key was rejected. Check or re-paste your key in Settings.',
        });
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        return res.status(429).json({
          error: 'Your Gemini API key reached its rate limit. Wait a moment and try again.',
        });
      }
      return res.status(500).json({ error: 'Could not generate quiz right now. Please retry.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Recall OS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
