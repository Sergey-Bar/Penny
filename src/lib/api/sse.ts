// Sync and model pulls send one JSON data line per named event.
// A read can end anywhere, including between the event name and its data.
export async function readJsonEvents<Type extends string, Data>(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onEvent: (event: { type: Type; data: Data }) => void,
): Promise<void> {
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) return;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (line === "") {
        currentEvent = "";
      } else if (line.startsWith("event: ")) {
        currentEvent = line.slice(7).trim();
      } else if (line.startsWith("data: ") && currentEvent) {
        try {
          const data = JSON.parse(line.slice(6));
          onEvent({ type: currentEvent as Type, data });
        } catch {
          // Skip malformed JSON.
        }
        currentEvent = "";
      }
    }
  }
}
