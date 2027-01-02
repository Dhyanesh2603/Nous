import React, { useEffect, useRef } from 'react';
import Prism from 'prismjs';
import 'prismjs/themes/prism-tomorrow.css';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';

interface CodePreviewProps {
  content: string;
  language?: string;
  startLine?: number;
  endLine?: number;
}

export const CodePreview: React.FC<CodePreviewProps> = ({
  content,
  language = 'typescript',
  startLine,
  endLine,
}) => {
  const codeRef = useRef<HTMLElement>(null);

  const prismLang =
    language === 'python' ? 'python' :
    language === 'tsx' ? 'tsx' :
    language === 'jsx' ? 'jsx' :
    language === 'javascript' ? 'javascript' : 'typescript';

  useEffect(() => {
    if (codeRef.current) {
      codeRef.current.textContent = content;
      Prism.highlightElement(codeRef.current);
    }
  }, [content, prismLang]);

  const lines = content.split('\n');

  return (
    <div
      style={{
        backgroundColor: '#0c0c0e',
        borderColor: 'var(--border-default)',
      }}
      className="code-viewer-container rounded-md border font-mono text-xs overflow-x-auto"
    >
      <div className="flex select-none">
        {/* Line Numbers Column */}
        <div
          style={{
            backgroundColor: '#111113',
            borderColor: '#1f1f23',
            color: '#71717a',
          }}
          className="px-3 py-3 text-right select-none border-r tabular-nums"
        >
          {lines.map((_, idx) => {
            const lineNo = idx + 1;
            const isHighlighted = startLine && endLine && lineNo >= startLine && lineNo <= endLine;
            return (
              <div
                key={idx}
                style={
                  isHighlighted
                    ? { color: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.14)' }
                    : undefined
                }
                className={`${isHighlighted ? 'font-semibold' : ''} leading-5`}
              >
                {lineNo}
              </div>
            );
          })}
        </div>

        {/* Code Content Column */}
        <div className="p-3 flex-1 overflow-x-auto">
          <pre className="!m-0 !p-0 !bg-transparent font-mono leading-5">
            <code
              key={`${prismLang}:${content}`}
              ref={codeRef}
              className={`language-${prismLang}`}
            >
              {content}
            </code>
          </pre>
        </div>
      </div>
    </div>
  );
};
