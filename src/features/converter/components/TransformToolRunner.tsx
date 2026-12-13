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
        setResult({ output: '', meta: 'Enter input to run transform.' });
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Hardware Options Bar */}
      {tool.optionFields && tool.optionFields.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: '12px',
            padding: '12px',
            background: '#E6E2D8',
            border: '2px solid #1C1B18',
          }}
        >
          {tool.optionFields.map((field) => {
            const val = options[field.key] ?? field.defaultValue;
            if (field.type === 'boolean') {
              return (
                <label
                  key={field.key}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', cursor: 'pointer', paddingBottom: '6px' }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) =>
                      setOptions((prev) => ({ ...prev, [field.key]: e.target.checked }))
                    }
                  />
                  <span className="cf-mono-label" style={{ color: '#1C1B18' }}>
                    {field.label}
                  </span>
                </label>
              );
            }

            if (field.type === 'select') {
              return (
                <div key={field.key} style={{ minWidth: '150px' }}>
                  <label className="cf-mono-label" htmlFor={`cf-opt-${field.key}`}>
                    {field.label}
                  </label>
                  <select
                    id={`cf-opt-${field.key}`}
                    className="cf-select"
                    style={{ marginTop: '4px' }}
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
              <div key={field.key} style={{ minWidth: field.type === 'number' ? '100px' : '180px' }}>
                <label className="cf-mono-label" htmlFor={`cf-opt-${field.key}`}>
                  {field.label}
                </label>
                <input
                  id={`cf-opt-${field.key}`}
                  type={field.type === 'number' ? 'number' : 'text'}
                  min={field.min}
                  max={field.max}
                  className="cf-input"
                  style={{ marginTop: '4px' }}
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
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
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
          {running ? 'RUNNING...' : tool.allowEmptyInput ? 'REGENERATE' : 'RUN'}
        </button>

        {tool.swapOptionKey && (
          <button
            type="button"
            className="cf-keycap cf-keycap--sm"
            disabled={!result.output}
            onClick={handleSwap}
          >
            <ArrowsLeftRight size={14} weight="bold" />
            SWAP DIRECTION
          </button>
        )}

        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          disabled={!result.output}
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={14} weight="bold" /> : <Copy size={14} weight="bold" />}
          {copied ? 'COPIED' : 'COPY OUTPUT'}
        </button>

        <button
          type="button"
          className="cf-keycap cf-keycap--sm"
          disabled={!result.output}
          onClick={handleDownload}
        >
          <DownloadSimple size={14} weight="bold" />
          DOWNLOAD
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
            CLEAR
          </button>
        )}
      </div>

      {/* Color Swatch Preview if present */}
      {result.swatchHex && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 12px',
            border: '2px solid #1C1B18',
            background: '#FAF8F4',
          }}
        >
          <div
            style={{
              width: '54px',
              height: '38px',
              background: result.swatchHex,
              border: '2px solid #1C1B18',
            }}
          />
          <span className="cf-mono-label" style={{ color: '#1C1B18', fontSize: '13px' }}>
            ACTIVE SWATCH: {result.swatchHex}
          </span>
        </div>
      )}

      {result.error && <div className="cf-banner cf-banner--error">{result.error}</div>}

      {/* Dual Cassette Editor */}
      <div className={tool.allowEmptyInput ? undefined : 'cf-split-grid'}>
        {!tool.allowEmptyInput && (
          <div>
            <label className="cf-mono-label" htmlFor="cf-transform-input">
              INPUT TAPE
            </label>
            <textarea
              id="cf-transform-input"
              className="cf-textarea"
              style={{ marginTop: '6px' }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tool.inputPlaceholder || 'Paste input here...'}
            />
          </div>
        )}

        <div>
          <label className="cf-mono-label" htmlFor="cf-transform-output">
            OUTPUT READOUT
          </label>
          <textarea
            id="cf-transform-output"
            className="cf-textarea"
            style={{ marginTop: '6px', background: '#F4F1E9' }}
            readOnly
            value={result.output}
            placeholder="Output will appear here..."
          />
        </div>
      </div>

      <div className="cf-readout">
        <span>TOOL: {tool.id.toUpperCase()}</span>
        <span>{result.meta || (running ? 'PROCESSING...' : 'READY')}</span>
      </div>
    </div>
  );
};
