import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  Check,
  Copy,
  DownloadSimple,
  Play,
  Trash,
} from '@phosphor-icons/react';
import type { ConverterToolDefinition, TransformToolResult } from '../tools/toolTypes';

interface TransformToolRunnerProps {
  tool: ConverterToolDefinition;
  initialInput?: string;
  initialOptions?: Record<string, string | boolean | number>;
  autoRunToken?: number;
  onResultReady?: (summary: string) => void;
}

export const TransformToolRunner: React.FC<TransformToolRunnerProps> = ({
  tool,
  initialInput,
  initialOptions,
  autoRunToken = 0,
  onResultReady,
}) => {
  const [input, setInput] = useState<string>(initialInput ?? tool.sampleInput ?? '');
  const [options, setOptions] = useState<Record<string, string | boolean | number>>({
    ...(tool.defaultOptions ?? {}),
    ...(initialOptions ?? {}),
  });
  const [result, setResult] = useState<TransformToolResult>({ output: '' });
  const [running, setRunning] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    setInput(initialInput !== undefined ? initialInput : (tool.sampleInput ?? ''));
    setOptions({
      ...(tool.defaultOptions ?? {}),
      ...(initialOptions ?? {}),
    });
    setResult({ output: '' });
  }, [tool.id, tool.sampleInput, tool.defaultOptions, initialInput, initialOptions]);

  const execute = useCallback(
    async (nextInput: string, nextOptions: Record<string, string | boolean | number>) => {
      if (!tool.loadTransform) return;
      if (!nextInput.trim() && !tool.allowEmptyInput) {
        setResult({ output: '', meta: 'Enter input to run.' });
        return;
      }
      setRunning(true);
      try {
        const mod = await tool.loadTransform();
        const res = await mod.run(nextInput, nextOptions);
        setResult(res);
        if (!res.error && res.meta) {
          onResultReady?.(`${tool.shortName}: ${res.meta}`);
        }
      } catch (err) {
        setResult({
          output: '',
          error: err instanceof Error ? err.message : 'Transform execution failed.',
        });
      } finally {
        setRunning(false);
      }
    },
    [tool, onResultReady]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void execute(input, options);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [input, options, autoRunToken, execute]);

  const handleCopy = async () => {
    if (!result.output || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    if (!result.output) return;
    const blob = new Blob([result.output], { type: result.downloadMime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.downloadName || `${tool.id}-output.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSwap = () => {
    if (!result.output) return;
    const nextInput = result.output;
    const nextOptions = { ...options };
    if (tool.swapOptionKey && tool.swapMap) {
      const currentVal = String(nextOptions[tool.swapOptionKey] ?? '');
      if (tool.swapMap[currentVal]) {
        nextOptions[tool.swapOptionKey] = tool.swapMap[currentVal];
      }
    }
    setInput(nextInput);
    setOptions(nextOptions);
  };

  return (
    <div className="flex w-full flex-col gap-4">
      {tool.optionFields && tool.optionFields.length > 0 && (
        <div className="flex flex-wrap items-end gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
          {tool.optionFields.map((field) => {
            const val = options[field.key] ?? field.defaultValue;
            if (field.type === 'boolean') {
              return (
                <label
                  key={field.key}
                  className="inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-2 text-xs text-[#111111]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, [field.key]: e.target.checked }))
                    }
                    className="accent-[#111111]"
                  />
                  <span>{field.label}</span>
                </label>
              );
            }

            if (field.type === 'select') {
              return (
                <div key={field.key} className="min-w-[150px]">
                  <label className="cf-mono-label" htmlFor={`cf-opt-${field.key}`}>
                    {field.label}
                  </label>
                  <select
                    id={`cf-opt-${field.key}`}
                    className="cf-select mt-1"
                    value={String(val)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const numeric = typeof field.defaultValue === 'number' ? Number(raw) : raw;
                      setOptions((prev) => ({ ...prev, [field.key]: numeric }));
                    }}
                  >
                    {(field.options ?? []).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            return (
              <div key={field.key} className={field.type === 'number' ? 'min-w-[100px]' : 'min-w-[180px]'}>
                <label className="cf-mono-label" htmlFor={`cf-opt-${field.key}`}>
                  {field.label}
                </label>
                <input
                  id={`cf-opt-${field.key}`}
                  type={field.type === 'number' ? 'number' : 'text'}
                  min={field.min}
                  max={field.max}
                  className="cf-input mt-1"
                  value={String(val)}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      [field.key]: field.type === 'number' ? Number(e.target.value) : e.target.value,
                    }))
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Action Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="cf-keycap cf-keycap--orange cf-keycap--sm"
          disabled={running}
          onClick={() => void execute(input, options)}
        >
          {tool.allowEmptyInput ? (
            <ArrowCounterClockwise size={14} weight="bold" />
          ) : (
            <Play size={14} weight="fill" />
          )}
          <span>{running ? 'Running...' : tool.allowEmptyInput ? 'Regenerate' : 'Run'}</span>
        </button>

        {tool.swapOptionKey && (
          <button
            type="button"
            className="cf-keycap cf-keycap--sm"
            disabled={!result.output}
            onClick={handleSwap}
          >
            <ArrowsLeftRight size={14} weight="bold" />
            <span>Swap</span>
          </button>
        )}

        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          disabled={!result.output}
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={14} weight="bold" /> : <Copy size={14} weight="bold" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>

        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          disabled={!result.output}
          onClick={handleDownload}
        >
          <DownloadSimple size={14} weight="bold" />
          <span>Download</span>
        </button>

        {!tool.allowEmptyInput && (
          <button
            type="button"
            className="cf-keycap cf-keycap--sm"
            onClick={() => {
              setInput('');
              setResult({ output: '' });
            }}
          >
            <Trash size={14} weight="bold" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {result.swatchHex && (
        <div className="flex items-center gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-3">
          <div
            className="h-9 w-14 rounded border border-[#E5E7EB]"
            style={{ background: result.swatchHex }}
          />
          <span className="font-mono text-xs font-semibold text-[#111111]">
            {result.swatchHex}
          </span>
        </div>
      )}

      {result.error && <div className="cf-banner cf-banner--error">{result.error}</div>}

      <div className={tool.allowEmptyInput ? undefined : 'cf-split-grid'}>
        {!tool.allowEmptyInput && (
          <div>
            <label className="cf-mono-label" htmlFor="cf-transform-input">
              Input
            </label>
            <textarea
              id="cf-transform-input"
              className="cf-textarea mt-1.5"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tool.inputPlaceholder || 'Paste input here...'}
            />
          </div>
        )}

        <div>
          <label className="cf-mono-label" htmlFor="cf-transform-output">
            Output
          </label>
          <textarea
            id="cf-transform-output"
            className="cf-textarea mt-1.5 !bg-[#FAFAFA]"
            readOnly
            value={result.output}
            placeholder="Output will appear here..."
          />
        </div>
      </div>

      {result.meta && (
        <div className="cf-readout">
          <span>{tool.shortName}</span>
          <span>{result.meta}</span>
        </div>
      )}
    </div>
  );
};
