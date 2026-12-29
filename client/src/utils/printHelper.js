/**
 * Waits for images inside .print-sheet to finish loading, then opens the browser print dialog.
 */
export async function triggerPrint() {
  const images = Array.from(document.querySelectorAll('.print-sheet img'));
  await Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete) {
            if (img.decode) img.decode().then(resolve).catch(resolve);
            else resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 2500);
        })
    )
  );
  // Allow layout to settle before opening print dialog
  requestAnimationFrame(() => {
    setTimeout(() => window.print(), 80);
  });
}
