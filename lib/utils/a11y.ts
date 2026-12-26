import type React from "react";

/**
 * Triggers a click-equivalent callback when Enter or Space is pressed on a
 * non-native interactive element with `role="button"`.
 */
export function handleKeyboardActivation(e: React.KeyboardEvent, callback: () => void): void {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    callback();
  }
}
