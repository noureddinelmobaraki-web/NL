import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, DownloadSimple, QrCode, WifiHigh } from '@phosphor-icons/react';
import type { CustomToolPanelProps } from '../toolTypes';

type QrMode = 'text' | 'wifi';
type EccLevel = 'L' | 'M' | 'Q' | 'H';

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

const QrGeneratorTool: React.FC<CustomToolPanelProps> = ({
  initialInput = 'https://nl-platform.local/converter',
  onResultReady,
}) => {
  const [mode, setMode] = useState<QrMode>('text');
  const [textPayload, setTextPayload] = useState<string>(initialInput);
  const [wifiSsid, setWifiSsid] = useState<string>('NL-STUDIO-5G');
  const [wifiPass, setWifiPass] = useState<string>('');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [ecc, setEcc] = useState<EccLevel>('M');
  const [fgColor, setFgColor] = useState<string>('#111111');
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [status, setStatus] = useState<string>('Ready');

  const payload = useMemo(() => {
    if (mode === 'wifi') {
      const ssid = escapeWifiField(wifiSsid.trim() || 'WiFi');
      const pass = wifiAuth === 'nopass' ? '' : escapeWifiField(wifiPass);
      return `WIFI:T:${wifiAuth};S:${ssid};P:${pass};;`;
    }
    return textPayload.trim();
  }, [mode, textPayload, wifiSsid, wifiPass, wifiAuth]);

  const qrMatrix = useMemo(() => {
    if (!payload) return null;
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: ecc });
      const size = qr.modules.size;
      const cells: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if (qr.modules.get(x, y)) {
            cells.push({ x, y });
          }
        }
      }
      return { size, cells, error: null as string | null };
    } catch (err) {
      return {
        size: 0,
        cells: [],
        error: err instanceof Error ? err.message : 'Unable to generate QR matrix.',
      };
    }
  }, [payload, ecc]);

  const buildSvgMarkup = (): string => {
    if (!qrMatrix || qrMatrix.size === 0) return '';
    const margin = 4;
    const total = qrMatrix.size + margin * 2;
    const rects = qrMatrix.cells
      .map((c) => `<rect x="${c.x + margin}" y="${c.y + margin}" width="1" height="1" fill="${fgColor}"/>`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bgColor}"/>${rects}</svg>`;
  };

  const handleDownloadSvg = () => {
    const svg = buildSvgMarkup();
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nl-qr-code.svg';
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Downloaded SVG');
    onResultReady?.('Exported QR SVG');
  };

  const handleDownloadPng = async () => {
    if (!payload) return;
    try {
      const dataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: ecc,
        width: 512,
        margin: 4,
        color: { dark: fgColor, light: bgColor },
      });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'nl-qr-code.png';
      a.click();
      setStatus('Downloaded PNG');
      onResultReady?.('Exported QR PNG');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'PNG export failed.');
    }
  };

  const handleCopySvg = async () => {
    const svg = buildSvgMarkup();
    if (!svg || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(svg);
      setStatus('Copied SVG');
    } catch {
      setStatus('Clipboard write denied.');
    }
  };

  const margin = 4;
  const viewSize = qrMatrix ? qrMatrix.size + margin * 2 : 29;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="cf-segmented">
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${mode === 'text' ? 'is-active' : ''}`}
          onClick={() => setMode('text')}
        >
          <QrCode size={15} weight="duotone" />
          <span>URL / Text</span>
        </button>
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${mode === 'wifi' ? 'is-active' : ''}`}
          onClick={() => setMode('wifi')}
        >
          <WifiHigh size={15} weight="duotone" />
          <span>Wi-Fi</span>
        </button>
      </div>

      <div className="cf-split-grid">
        <div className="flex flex-col gap-3">
          {mode === 'text' ? (
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-text">
                Payload
              </label>
              <textarea
                id="cf-qr-text"
                className="cf-textarea mt-1.5 !min-h-[140px]"
                value={textPayload}
                onChange={(e) => setTextPayload(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div>
                <label className="cf-mono-label" htmlFor="cf-qr-ssid">
                  SSID
                </label>
                <input
                  id="cf-qr-ssid"
                  className="cf-input mt-1"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                />
              </div>
              <div>
                <label className="cf-mono-label" htmlFor="cf-qr-auth">
                  Security
                </label>
                <select
                  id="cf-qr-auth"
                  className="cf-select mt-1"
                  value={wifiAuth}
                  onChange={(e) => setWifiAuth(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open</option>
                </select>
              </div>
              {wifiAuth !== 'nopass' && (
                <div>
                  <label className="cf-mono-label" htmlFor="cf-qr-pass">
                    Password
                  </label>
                  <input
                    id="cf-qr-pass"
                    type="password"
                    className="cf-input mt-1"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder="Wi-Fi password"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-ecc">
                ECC
              </label>
              <select
                id="cf-qr-ecc"
                className="cf-select mt-1"
                value={ecc}
                onChange={(e) => setEcc(e.target.value as EccLevel)}
              >
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-fg">
                Ink
              </label>
              <input
                id="cf-qr-fg"
                type="color"
                className="cf-input mt-1 !h-11 sm:!h-10 !p-1"
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
              />
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-bg">
                Background
              </label>
              <input
                id="cf-qr-bg"
                type="color"
                className="cf-input mt-1 !h-11 sm:!h-10 !p-1"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-5">
          {qrMatrix?.error ? (
            <div className="cf-banner cf-banner--error">{qrMatrix.error}</div>
          ) : qrMatrix && qrMatrix.size > 0 ? (
            <svg
              width={220}
              height={220}
              viewBox={`0 0 ${viewSize} ${viewSize}`}
              shapeRendering="crispEdges"
              role="img"
              aria-label="Generated QR Code"
              className="rounded border border-[#E5E7EB]"
              style={{ background: bgColor }}
            >
              <rect width={viewSize} height={viewSize} fill={bgColor} />
              {qrMatrix.cells.map((cell) => (
                <rect
                  key={`${cell.x}-${cell.y}`}
                  x={cell.x + margin}
                  y={cell.y + margin}
                  width={1}
                  height={1}
                  fill={fgColor}
                />
              ))}
            </svg>
          ) : (
            <span className="cf-mono-label">Enter data to generate QR</span>
          )}

          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="cf-keycap cf-keycap--orange cf-keycap--sm" onClick={handleDownloadPng}>
              <DownloadSimple size={14} weight="bold" />
              <span>PNG</span>
            </button>
            <button type="button" className="cf-keycap cf-keycap--sm" onClick={handleDownloadSvg}>
              <DownloadSimple size={14} weight="bold" />
              <span>SVG</span>
            </button>
            <button type="button" className="cf-keycap cf-keycap--sm" onClick={handleCopySvg}>
              <Copy size={14} weight="bold" />
              <span>Copy SVG</span>
            </button>
          </div>
        </div>
      </div>

      <div className="cf-readout">
        <span>{status}</span>
        <span>{qrMatrix ? `${qrMatrix.size}x${qrMatrix.size} · ECC ${ecc}` : 'Idle'}</span>
      </div>
    </div>
  );
};

export default QrGeneratorTool;
