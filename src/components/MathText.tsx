import React, { useEffect, useMemo, useRef } from 'react';
import katex from 'katex';
import {
  type SanitizedMathNode,
  parseMathText,
  parseSanitizedMathML,
} from '../utils/math';

interface KatexNodeProps {
  latex: string;
  display: boolean;
}

function KatexNode({ latex, display }: KatexNodeProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(latex, el, {
        displayMode: display,
        output: 'htmlAndMathml',
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, display]);

  return (
    <span
      ref={ref}
      className={
        display
          ? 'block my-1.5 overflow-x-auto max-w-full py-0.5'
          : 'inline-block align-baseline max-w-full overflow-x-auto'
      }
    />
  );
}

function renderSanitizedMathNode(
  node: SanitizedMathNode,
  key: string | number,
): React.ReactNode {
  // Skip raw LaTeX annotation nodes so browsers render the visual MathML cleanly
  if (node.tag === 'annotation') return null;

  const props: Record<string, unknown> = { key, ...node.attrs };
  return React.createElement(
    node.tag,
    props,
    ...node.children.map((child, idx) =>
      typeof child === 'string'
        ? child
        : renderSanitizedMathNode(child, `${key}-${idx}`),
    ),
  );
}

function SafeMathMLNode({ markup }: { markup: string }) {
  const tree = useMemo(() => parseSanitizedMathML(markup), [markup]);

  if (!tree) {
    return (
      <code className="font-mono text-xs text-rose-700 dark:text-rose-300 break-all">
        {markup}
      </code>
    );
  }

  const isBlock = tree.attrs.display === 'block';
  return (
    <span
      className={
        isBlock
          ? 'mathml-render block my-1.5 overflow-x-auto max-w-full py-0.5'
          : 'mathml-render inline-block align-baseline max-w-full overflow-x-auto'
      }
    >
      {renderSanitizedMathNode(tree, 'math-root')}
    </span>
  );
}

interface MathTextProps {
  text: string;
  mode?: 'prose' | 'formula';
  className?: string;
}

export function MathText({
  text,
  mode = 'prose',
  className = '',
}: MathTextProps) {
  const segments = useMemo(
    () => parseMathText(text, mode === 'formula'),
    [text, mode],
  );

  if (!text) return null;

  return (
    <div
      className={`math-text break-words ${
        mode === 'formula' ? 'whitespace-pre-wrap' : 'whitespace-pre-wrap'
      } ${className}`}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        if (seg.type === 'latex') {
          return (
            <KatexNode
              key={idx}
              latex={seg.value}
              display={seg.display}
            />
          );
        }
        return <SafeMathMLNode key={idx} markup={seg.value} />;
      })}
    </div>
  );
}

export function MathFormula({
  latex,
  display = false,
  className = '',
}: {
  latex: string;
  display?: boolean;
  className?: string;
}) {
  return (
    <span className={`math-text ${className}`}>
      <KatexNode latex={latex} display={display} />
    </span>
  );
}
