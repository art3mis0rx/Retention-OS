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

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the environment.');
  }
  return new GoogleGenAI({
    apiKey,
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
      const { concepts = [], traps = [] } = req.body ?? {};
      const ai = getAiClient();

      const safeConcepts = Array.isArray(concepts) ? concepts.slice(0, 12) : [];
      const safeTraps = Array.isArray(traps) ? traps.slice(0, 8) : [];

      const prompt = `You are an elite JEE Main & Advanced professor.
Write exactly 5 original multiple-choice questions mixing different chapters so consecutive questions differ (interleaving).
Student's logged concepts: ${JSON.stringify(safeConcepts)}
Student's active traps to exploit: ${JSON.stringify(safeTraps)}

Requirements:
- If the student's concepts/traps list is small or empty, draw high-yield JEE Main & Advanced problems across Physics, Chemistry, and Mathematics.
- Distractors must reflect realistic student calculation, sign, or unit mistakes.
- Use clean Unicode symbols for math (e.g. Δ, θ, π, √, ², ³, →, ≠, ≤, ≥, ∫, ∑) — NO LaTeX backslashes and NO dollar signs ($).
- Each question must have exactly 4 concise options in "opts", and "ans" must be the 0-based index (0, 1, 2, or 3).
- "sol" must give a crisp step-by-step derivation from the root equation.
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
                  description: 'One of Physics, Physical Chem, Organic Chem, Inorganic Chem, or Maths',
                },
                chapter: {
                  type: Type.STRING,
                  description: 'Specific JEE chapter name',
                },
                q: {
                  type: Type.STRING,
                  description: 'Full JEE-level question text using clean Unicode math',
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
                  description: 'Step-by-step solution starting from the root equation',
                },
                trap: {
                  type: Type.STRING,
                  description: 'Common trap or sign/unit pitfall exploited by the distractors',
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

      const questions = parsed.slice(0, 5).map((item) => ({
        subject: String(item.subject || 'Physics'),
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
      console.error('Quiz generation error:', message);
      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('GEMINI_API_KEY')) {
        return res.status(401).json({
          error: 'Gemini API key is missing or invalid. Check Settings > Secrets in AI Studio.',
        });
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        return res.status(429).json({
          error: 'Rate limit reached. Please wait a moment and try again.',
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

    // Prevent @vite/client from opening an unsupported HMR WebSocket in preview proxies
    // while preserving updateStyle/removeStyle and createHotContext exports for Vite dev modules.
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
    console.log(`JEE Recall OS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
