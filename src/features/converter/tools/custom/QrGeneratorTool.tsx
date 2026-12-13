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
  const [fgColor, setFgColor] = useState<string>('#1C1B18');
  const [bgColor, setBgColor] = useState<string>('#FAF8F4');
  const [status, setStatus] = useState<string>('QR matrix rendered locally.');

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
    setStatus('Downloaded SVG vector QR code.');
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
      setStatus('Downloaded 512x512 PNG QR code.');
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
      setStatus('Copied SVG markup to clipboard.');
    } catch {
      setStatus('Clipboard write denied by browser.');
    }
  };

  const margin = 4;
  const viewSize = qrMatrix ? qrMatrix.size + margin * 2 : 29;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div className="cf-segmented">
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${mode === 'text' ? 'is-active' : ''}`}
          onClick={() => setMode('text')}
        >
          <QrCode size={15} weight="duotone" />
          URL / TEXT
        </button>
        <button
          type="button"
          className={`cf-keycap cf-keycap--sm ${mode === 'wifi' ? 'is-active' : ''}`}
          onClick={() => setMode('wifi')}
        >
          <WifiHigh size={15} weight="duotone" />
          WI-FI CONFIG
        </button>
      </div>

      <div className="cf-split-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {mode === 'text' ? (
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-text">
                PAYLOAD (URL OR TEXT)
              </label>
              <textarea
                id="cf-qr-text"
                className="cf-textarea"
                style={{ minHeight: '140px', marginTop: '6px' }}
                value={textPayload}
                onChange={(e) => setTextPayload(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label className="cf-mono-label" htmlFor="cf-qr-ssid">
                  NETWORK NAME (SSID)
                </label>
                <input
                  id="cf-qr-ssid"
                  className="cf-input"
                  style={{ marginTop: '4px' }}
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                />
              </div>
              <div>
                <label className="cf-mono-label" htmlFor="cf-qr-auth">
                  SECURITY
                </label>
                <select
                  id="cf-qr-auth"
                  className="cf-select"
                  style={{ marginTop: '4px' }}
                  value={wifiAuth}
                  onChange={(e) => setWifiAuth(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open Network</option>
                </select>
              </div>
              {wifiAuth !== 'nopass' && (
                <div>
                  <label className="cf-mono-label" htmlFor="cf-qr-pass">
                    PASSWORD
                  </label>
                  <input
                    id="cf-qr-pass"
                    type="password"
                    className="cf-input"
                    style={{ marginTop: '4px' }}
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder="Enter Wi-Fi passphrase"
                  />
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-ecc">
                ECC LEVEL
              </label>
              <select
                id="cf-qr-ecc"
                className="cf-select"
                style={{ marginTop: '4px' }}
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
                INK
              </label>
              <input
                id="cf-qr-fg"
                type="color"
                className="cf-input"
                style={{ marginTop: '4px', height: '40px', padding: '4px' }}
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
              />
            </div>
            <div>
              <label className="cf-mono-label" htmlFor="cf-qr-bg">
                PAPER
              </label>
              <input
                id="cf-qr-bg"
                type="color"
                className="cf-input"
                style={{ marginTop: '4px', height: '40px', padding: '4px' }}
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '18px',
            background: '#D8D3C5',
            border: '2px solid #1C1B18',
          }}
        >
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
              style={{ border: '2px solid #1C1B18', background: bgColor }}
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
            <span className="cf-mono-label">ENTER DATA TO GENERATE MATRIX</span>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center' }}>
            <button type="button" className="cf-keycap cf-keycap--orange cf-keycap--sm" onClick={handleDownloadPng}>
              <DownloadSimple size={14} weight="bold" />
              PNG 512PX
            </button>
            <button type="button" className="cf-keycap cf-keycap--sm" onClick={handleDownloadSvg}>
              <DownloadSimple size={14} weight="bold" />
              SVG VECTOR
            </button>
            <button type="button" className="cf-keycap cf-keycap--sm" onClick={handleCopySvg}>
              <Copy size={14} weight="bold" />
              COPY SVG
            </button>
          </div>
        </div>
      </div>

      <div className="cf-readout">
        <span>{status}</span>
        <span>{qrMatrix ? `${qrMatrix.size}x${qrMatrix.size} MODULES · ECC ${ecc}` : 'IDLE'}</span>
      </div>
    </div>
  );
};

export default QrGeneratorTool;
