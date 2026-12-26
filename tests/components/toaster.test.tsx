import { act, render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";

async function placement(narrow: boolean) {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: narrow && media.includes("max-width"),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  render(<Toaster />);
  act(() => void toast("Saved"));
  const list = await waitFor(() => {
    const el = document.querySelector<HTMLElement>("[data-sonner-toaster]");
    if (!el) throw new Error("no toaster yet");
    return el;
  });
  return { y: list.dataset.yPosition, bottom: list.style.getPropertyValue("--offset-bottom") };
}

describe("Toaster", () => {
  it("sits above the bottom bar on a wide screen", async () => {
    expect(await placement(false)).toEqual({ y: "bottom", bottom: "8rem" });
  });

  it("moves to the top on a phone", async () => {
    expect((await placement(true)).y).toBe("top");
  });
});
