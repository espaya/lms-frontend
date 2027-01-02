import React, { useCallback, useEffect, useRef, useState } from "react";

function normalizeSignatureSource(value) {
  if (!value) return "";
  if (typeof value === "object") {
    return normalizeSignatureSource(
      value.dataUrl || value.data_url || value.url || value.data || value.base64 || ""
    );
  }
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^(data:image\/|https?:\/\/|blob:)/i.test(trimmed)) return trimmed;
  // Support legacy records that store only the Base64 PNG payload.
  return `data:image/png;base64,${trimmed}`;
}

/** Browser-only signature pad. Emits a PNG data URL or an empty string when cleared. */
export default function SignatureCapture({ value = "", onChange, disabled = false, label = "Draw your signature" }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const imageLoadRef = useRef(0);
  const [hasSignature, setHasSignature] = useState(Boolean(normalizeSignatureSource(value)));

  const paintSavedSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const source = normalizeSignatureSource(value);
    const loadId = ++imageLoadRef.current;
    const context = canvas.getContext("2d");
    if (!source) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      hasInkRef.current = false;
      setHasSignature(false);
      return;
    }

    const image = new Image();
    image.onload = () => {
      if (loadId !== imageLoadRef.current || !canvasRef.current) return;
      const currentCanvas = canvasRef.current;
      const currentContext = currentCanvas.getContext("2d");
      currentContext.clearRect(0, 0, currentCanvas.width, currentCanvas.height);
      currentContext.drawImage(image, 0, 0, currentCanvas.width, currentCanvas.height);
      hasInkRef.current = true;
      setHasSignature(true);
    };
    image.onerror = () => {
      if (loadId !== imageLoadRef.current) return;
      hasInkRef.current = false;
      setHasSignature(false);
    };
    image.src = source;
  }, [value]);

  useEffect(() => {
    paintSavedSignature();
    return () => {
      imageLoadRef.current += 1;
    };
  }, [paintSavedSignature]);

  const point = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / Math.max(rect.width, 1)),
      y: (event.clientY - rect.top) * (canvas.height / Math.max(rect.height, 1)),
    };
  };

  const start = (event) => {
    if (disabled || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const p = point(event);
    drawingRef.current = true;
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch (_) {
      // Pointer capture may be unavailable in older browsers.
    }
    context.beginPath();
    context.moveTo(p.x, p.y);
    context.lineTo(p.x + 0.1, p.y + 0.1);
    context.lineWidth = 2.2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#172033";
    context.stroke();
    hasInkRef.current = true;
    setHasSignature(true);
    event.preventDefault();
  };

  const draw = (event) => {
    if (!drawingRef.current || disabled || !canvasRef.current) return;
    const context = canvasRef.current.getContext("2d");
    const p = point(event);
    context.lineTo(p.x, p.y);
    context.stroke();
    event.preventDefault();
  };

  const finish = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (hasInkRef.current && canvasRef.current) {
      onChange?.(canvasRef.current.toDataURL("image/png"));
    }
  };

  const clear = () => {
    if (disabled || !canvasRef.current) return;
    imageLoadRef.current += 1;
    canvasRef.current.getContext("2d").clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    drawingRef.current = false;
    hasInkRef.current = false;
    setHasSignature(false);
    onChange?.("");
  };

  return (
    <div className={`fb-signature-capture ${disabled ? "is-disabled" : ""}`}>
      <span className="fb-signature-label">{label}</span>
      <canvas
        ref={canvasRef}
        width={700}
        height={180}
        aria-label="Signature drawing area"
        role="img"
        onPointerDown={start}
        onPointerMove={draw}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={finish}
      />
      <div className="fb-signature-actions">
        <small>{hasSignature ? "Signature captured" : "Use your mouse, finger or stylus to sign above."}</small>
        <button type="button" onClick={clear} disabled={disabled || !hasSignature}>Clear signature</button>
      </div>
    </div>
  );
}
