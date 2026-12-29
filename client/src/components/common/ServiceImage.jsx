import React, { useState, useEffect } from 'react';
import { ImageIcon } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client';

export default function ServiceImage({ src, alt = '', className = 'h-16 w-16', rounded = 'rounded-lg' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} ${rounded} bg-gradient-to-br from-brand-purple to-brand-navyLight flex flex-col items-center justify-center text-white/90 shrink-0 overflow-hidden`}
        title={alt}
      >
        <ImageIcon className="h-6 w-6 opacity-80" />
      </div>
    );
  }

  return (
    <img
      src={resolveAssetUrl(src)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} ${rounded} object-cover bg-slate-100 shrink-0`}
    />
  );
}
