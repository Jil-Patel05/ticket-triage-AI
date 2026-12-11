export function ignoreLetterShortcut(event: KeyboardEvent) {
  return event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
    Boolean(document.querySelector('dialog[open]')) ||
    (event.target instanceof HTMLElement && Boolean(
      event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'),
    ))
}
