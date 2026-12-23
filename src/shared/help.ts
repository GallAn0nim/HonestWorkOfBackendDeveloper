function helpPopover(id: string, body: string) {
  return `
  <div id="${id}" class="info" popover>
    <button type="button" class="round" popovertarget="${id}" popovertargetaction="hide" aria-label="Close info">✕</button>
    ${body}
  </div>`;
}

export function helpButtons(id: string, label: string) {
  return `
  <span class="help open-only">
    <button type="button" class="round info-btn" popovertarget="${id}-about" aria-label="About ${label}">i</button>
    <button type="button" class="round tech-btn" popovertarget="${id}-info" aria-label="How ${label} works">t</button>
  </span>`;
}

export function helpPopovers(id: string, about: string, tech: string) {
  return helpPopover(`${id}-about`, about) + helpPopover(`${id}-info`, tech);
}
