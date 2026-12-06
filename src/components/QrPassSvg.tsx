import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrPassSvgProps {
  value: string;
  size?: number;
}

export function QrPassSvg({ value, size = 148 }: QrPassSvgProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="border border-zinc-200 bg-zinc-50 flex items-center justify-center text-xs text-zinc-400"
      >
        Generating QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt="Signed event entry QR code"
      width={size}
      height={size}
      className="border border-zinc-200 bg-white block"
    />
  );
}
