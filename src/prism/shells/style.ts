/** Each shell imports its CSS as text in its own dynamic chunk. Mount the
 * sheet and the view together inside the root that persists across Astro
 * navigations, before the shell measures its first screen. */
export function shellStyle(lens: string, ...sheets: string[]) {
  const style = document.createElement("style");
  style.dataset.shellStyle = lens;
  style.textContent = sheets.join("\n");
  return style;
}
