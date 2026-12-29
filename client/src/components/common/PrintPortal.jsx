import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders printable A4 content into a portal attached directly to <body>.
 * In print mode, the whole app shell is hidden and only this portal is printed.
 */
export default function PrintPortal({ children, active = true }) {
  const [container] = useState(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.className = 'print-root';
    return el;
  });

  useEffect(() => {
    if (!container || !active) return undefined;
    document.body.appendChild(container);
    return () => {
      if (container.parentNode) container.parentNode.removeChild(container);
    };
  }, [container, active]);

  if (!container || !active) return null;
  return createPortal(<div className="print-sheet">{children}</div>, container);
}
