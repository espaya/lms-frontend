import React, { useCallback, useEffect, useRef, useState } from "react";

/** Browser-only signature pad for interactive form previews. Returns a PNG data URL. */
export default function SignatureCapture({ value = "", onChange, disabled = false, label = "Draw your signature" }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [hasSignature, setHasSignature] = useState(Boolean(value));

  const paintSavedSignature = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!value) {
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      hasInkRef.current = false;
      setHasSignature(false);
      return;
    }
    const image = new Image();
    image.onload = () => {
      const context = canvas.getContext("2d");
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      hasInkRef.current = true;
      setHasSignature(true);
    };
    image.src = value;
  }, [value]);

  useEffect(() => {
    paintSavedSignature();
  }, [paintSavedSignature]);

  const point = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const start = (event) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const p = point(event);
    drawingRef.current = true;
    canvas.setPointerCapture?.(event.pointerId);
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
    if (!drawingRef.current || disabled) return;
    const context = canvasRef.current.getContext("2d");
    const p = point(event);
    context.lineTo(p.x, p.y);
    context.stroke();
    hasInkRef.current = true;
    setHasSignature(true);
    event.preventDefault();
  };

  const finish = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (hasInkRef.current && canvasRef.current) onChange?.(canvasRef.current.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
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
