import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CountUp } from "@/hooks/use-count-up";

const show = (value: number) => <CountUp value={value}>{(n) => <p>{n}</p>}</CountUp>;

describe("CountUp", () => {
  afterEach(() => document.documentElement.classList.remove("a11y-no-motion"));

  it("lands on the exact value, first time and on a change", async () => {
    const { rerender } = render(show(1234.56));
    await waitFor(() => expect(screen.getByText("1234.56")).toBeInTheDocument(), { timeout: 2000 });
    rerender(show(-20));
    await waitFor(() => expect(screen.getByText("-20")).toBeInTheDocument(), { timeout: 2000 });
  });

  it("shows the value at once when motion is off", () => {
    document.documentElement.classList.add("a11y-no-motion");
    render(show(500));
    expect(screen.getByText("500")).toBeInTheDocument();
  });
});
