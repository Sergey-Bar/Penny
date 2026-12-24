import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useRoomAbove } from "@/hooks/use-room-above";

function Bar({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useRoomAbove(ref, open);
  return <div ref={ref} data-testid="bar" />;
}

afterEach(() => vi.unstubAllGlobals());

it("counts only the part of the page the keyboard leaves visible", () => {
  const viewport = Object.assign(new EventTarget(), { offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  const { getByTestId } = render(<Bar open />);
  const bar = getByTestId("bar");
  vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 617 } as DOMRect);
  act(() => void viewport.dispatchEvent(new Event("resize")));
  expect(bar.style.getPropertyValue("--room-above")).toBe("601px");

  viewport.offsetTop = 312;
  act(() => void viewport.dispatchEvent(new Event("scroll")));
  expect(bar.style.getPropertyValue("--room-above")).toBe("289px");
});
