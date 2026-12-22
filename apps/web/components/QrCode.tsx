"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** An inline SVG QR code, generated in the browser (no network request). */
export function QrCode({ value, label }: { value: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((s) => {
      if (alive) setSvg(s);
    });
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label}
      className="mx-auto aspect-square w-48 rounded-lg border border-stone-200 bg-white p-2"
      // The SVG comes from the qrcode library for a value we created.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
