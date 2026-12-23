/**
 * Dictation for the bottom bar. The bar already draws the microphone and puts `onText` where the cursor is, so
 * turning it on means filling in this hook only.
 *
 * shortcut: no engine yet, so `available` is false and the microphone says "coming soon". The browser's own
 * SpeechRecognition sends the recording to the browser maker's servers, which breaks "stays on your computer".
 * When a local engine is added, also allow `microphone=(self)` in next.config.ts (it is blocked today).
 */
export function useDictation(_onText: (text: string) => void): {
  available: boolean;
  listening: boolean;
  toggle: () => void;
} {
  return { available: false, listening: false, toggle: () => {} };
}
