import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  RotateCw,
  ScanLine,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

interface TicketScanModalProps {
  onClose: () => void;
  onComplete: (dataUrl: string) => Promise<void>;
}

export function TicketScanModal({ onClose, onComplete }: TicketScanModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'camera' | 'crop'>('camera');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);

  // Captured raw image data URL before cropping/rotation/enhancement
  const [capturedUrl, setCapturedUrl] = useState('');
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [enhanceScan, setEnhanceScan] = useState(true);
  const [cropTop, setCropTop] = useState(8);
  const [cropBottom, setCropBottom] = useState(8);
  const [cropLeft, setCropLeft] = useState(8);
  const [cropRight, setCropRight] = useState(8);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  function stopCamera() {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraReady(false);
  }

  useEffect(() => {
    if (mode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError('');
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera scanner requires HTTPS or localhost. Choose a photo below to crop & scan it.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(
            'Could not access live camera (check permissions or HTTPS). You can still import a photo to crop and scan.'
          );
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [mode]);

  function handleCaptureFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.92));
    setRotation(0);
    setCropTop(10);
    setCropBottom(10);
    setCropLeft(10);
    setCropRight(10);
    setMode('crop');
  }

  function handlePickFile(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedUrl(reader.result);
        setRotation(0);
        setCropTop(4);
        setCropBottom(4);
        setCropLeft(4);
        setCropRight(4);
        setMode('crop');
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleConfirmScan() {
    if (!capturedUrl) return;
    setSaveError('');
    setSaving(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode captured image.'));
        el.src = capturedUrl;
      });

      // Step 1: Draw rotated source onto intermediate canvas
      const rad = (rotation * Math.PI) / 180;
      const swap = rotation % 180 !== 0;
      const rotW = swap ? img.naturalHeight : img.naturalWidth;
      const rotH = swap ? img.naturalWidth : img.naturalHeight;

      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = rotW;
      rotCanvas.height = rotH;
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) throw new Error('Canvas unavailable.');
      rotCtx.translate(rotW / 2, rotH / 2);
      rotCtx.rotate(rad);
      rotCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      // Step 2: Crop tightly according to user scan borders
      const sx = Math.round((cropLeft / 100) * rotW);
      const sy = Math.round((cropTop / 100) * rotH);
      const sw = Math.max(10, Math.round(((100 - cropLeft - cropRight) / 100) * rotW));
      const sh = Math.max(10, Math.round(((100 - cropTop - cropBottom) / 100) * rotH));

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const outW = Math.max(1, Math.round(sw * scale));
      const outH = Math.max(1, Math.round(sh * scale));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) throw new Error('Canvas unavailable.');
      if (enhanceScan) {
        outCtx.filter = 'contrast(1.2) brightness(1.05) saturate(0.9)';
      }
      outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

      const finalDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
      await onComplete(finalDataUrl);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save scanned ticket stub.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 130 }}
      role="dialog"
      aria-modal="true"
      aria-label="Scan Movie Ticket Stub"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ScanLine size={18} />
            <h2 className="modal-title">
              {mode === 'camera' ? 'Scan Ticket Stub' : 'Crop & Clean Scan'}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            disabled={saving}
            aria-label="Close scanner"
          >
            <X size={18} />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
        />

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'camera' ? (
            <>
              <div className="scan-stage">
                {cameraError ? (
                  <div className="scan-fallback">
                    <ScanLine size={28} style={{ color: 'var(--silver)' }} />
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--silver)', textAlign: 'center' }}>
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={14} />
                      Choose Photo to Scan &amp; Crop
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="scan-video"
                    />
                    <div className="scan-guide-frame" aria-hidden="true">
                      <span className="scan-corner scan-corner--tl" />
                      <span className="scan-corner scan-corner--tr" />
                      <span className="scan-corner scan-corner--bl" />
                      <span className="scan-corner scan-corner--br" />
                      <span className="scan-guide-label mono">ALIGN TICKET STUB</span>
                    </div>
                  </>
                )}
              </div>

              <div className="scan-controls-row">
                <button
                  type="button"
                  className="btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  Import Photo
                </button>
                {!cameraError && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!cameraReady}
                    onClick={handleCaptureFrame}
                  >
                    <Camera size={14} />
                    Capture &amp; Crop
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="scan-crop-stage">
                <div className="scan-crop-preview-wrap">
                  <img
                    src={capturedUrl}
                    alt="Ticket stub scan preview"
                    className="scan-crop-img"
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      filter: enhanceScan ? 'contrast(1.2) brightness(1.05) saturate(0.9)' : 'none',
                    }}
                  />
                  <div
                    className="scan-crop-overlay"
                    style={{
                      top: `${cropTop}%`,
                      bottom: `${cropBottom}%`,
                      left: `${cropLeft}%`,
                      right: `${cropRight}%`,
                    }}
                  />
                </div>
              </div>

              <div className="scan-sliders-grid">
                <label className="scan-slider-item">
                  <span className="mono">Top {cropTop}%</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropTop}
                    onChange={(e) => setCropTop(Number(e.target.value))}
                  />
                </label>
                <label className="scan-slider-item">
                  <span className="mono">Bottom {cropBottom}%</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropBottom}
                    onChange={(e) => setCropBottom(Number(e.target.value))}
                  />
                </label>
                <label className="scan-slider-item">
                  <span className="mono">Left {cropLeft}%</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropLeft}
                    onChange={(e) => setCropLeft(Number(e.target.value))}
                  />
                </label>
                <label className="scan-slider-item">
                  <span className="mono">Right {cropRight}%</span>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={cropRight}
                    onChange={(e) => setCropRight(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="scan-controls-row">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                  >
                    <RotateCw size={13} />
                    Rotate
                  </button>
                  <button
                    type="button"
                    className={`ticket-enhance-toggle ${enhanceScan ? 'ticket-enhance-toggle--on' : ''}`}
                    onClick={() => setEnhanceScan((v) => !v)}
                  >
                    <Sparkles size={11} />
                    {enhanceScan ? 'Scan Clean: On' : 'Original'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={saving}
                    onClick={() => setMode('camera')}
                  >
                    Retake
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={saving}
                    onClick={handleConfirmScan}
                  >
                    {saving ? (
                      <>
                        <Loader2 size={14} />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Check size={14} />
                        Save Scanned Stub
                      </>
                    )}
                  </button>
                </div>
              </div>

              {saveError && (
                <div className="error-note" role="alert">
                  {saveError}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
