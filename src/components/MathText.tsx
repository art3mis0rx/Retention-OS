import React, { useEffect, useMemo, useRef } from 'react';
import katex from 'katex';
import {
  type SanitizedMathNode,
  hasChemfigCommand,
  parseMathText,
  parseSanitizedMathML,
  splitChemfigSegments,
} from '../utils/math';
import { ChemfigSvg } from './ChemfigSvg';

interface KatexNodeProps {
  latex: string;
  display: boolean;
  inlineMiddle?: boolean;
}

function KatexNode({ latex, display, inlineMiddle = false }: KatexNodeProps) {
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
          : inlineMiddle
            ? 'inline-flex items-center align-middle max-w-full overflow-x-auto'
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

function hasAdjacentChemfig(
  segments: ReturnType<typeof parseMathText>,
  index: number,
): boolean {
  const prev = index > 0 ? segments[index - 1] : null;
  const next = index < segments.length - 1 ? segments[index + 1] : null;
  return prev?.type === 'chemfig' || next?.type === 'chemfig';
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
    <div className={`math-text break-words whitespace-pre-wrap ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
        }
        if (seg.type === 'chemfig') {
          return (
            <ChemfigSvg key={idx} source={seg.value} display={seg.display} />
          );
        }
        if (seg.type === 'latex') {
          const nextToChemfig = hasAdjacentChemfig(segments, idx);
          return (
            <KatexNode
              key={idx}
              latex={seg.value}
              display={nextToChemfig ? false : seg.display}
              inlineMiddle={nextToChemfig}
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
  const hasChemfig = useMemo(() => hasChemfigCommand(latex), [latex]);
  const segments = useMemo(
    () => (hasChemfig ? splitChemfigSegments(latex, display, 'latex') : []),
    [hasChemfig, latex, display],
  );

  if (!hasChemfig) {
    return (
      <span className={`math-text ${className}`}>
        <KatexNode latex={latex} display={display} />
      </span>
    );
  }

  return (
    <span
      className={`math-text inline-flex flex-wrap items-center gap-x-1 gap-y-1 max-w-full ${
        display ? 'justify-center my-1.5 py-0.5' : 'align-middle'
      } ${className}`}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'chemfig') {
          return <ChemfigSvg key={idx} source={seg.value} display={false} />;
        }
        if (seg.type === 'latex') {
          return (
            <KatexNode
              key={idx}
              latex={seg.value}
              display={false}
              inlineMiddle
            />
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </span>
  );
}
