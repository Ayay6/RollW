/**
 * Thin wrapper over the Tauri window API. Every call is a no-op in a plain
 * browser, so the same UI runs in `npm run dev` and inside the desktop shell.
 */

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function win() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

export async function startDragging(): Promise<void> {
  if (isTauri) await (await win()).startDragging();
}

export async function setAlwaysOnTop(on: boolean): Promise<void> {
  if (isTauri) await (await win()).setAlwaysOnTop(on);
}

/**
 * The window keeps one width and only its height changes (downwards), so it
 * never has to move: moving and resizing a transparent window are two steps,
 * and the frames in between show up as ghosts.
 */
export async function resizeWindow(width: number, height: number): Promise<void> {
  if (!isTauri) return;
  const { LogicalSize } = await import("@tauri-apps/api/dpi");
  await (await win()).setSize(new LogicalSize(width, height));
}

export async function closeApp(): Promise<void> {
  if (isTauri) await (await win()).close();
  else window.close();
}
