import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { NumField } from "@/components/ui/num-field";

function Harness({ initial = 5, max }: { initial?: number; max?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumField id="x" label="Amount" value={value} onChange={setValue} max={max} />
      <output data-testid="value">{value}</output>
      <button type="button" onClick={() => setValue(42)}>
        reset
      </button>
    </>
  );
}

describe("NumField", () => {
  it("keeps a cleared field empty instead of snapping to 0", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByLabelText("Amount");
    await user.clear(input);
    expect(input).toHaveValue(null);
    expect(screen.getByTestId("value")).toHaveTextContent("0");
    await user.type(input, "1200");
    expect(input).toHaveValue(1200);
    expect(screen.getByTestId("value")).toHaveTextContent("1200");
  });

  it("follows an outside change and shows the clamped value on blur", async () => {
    const user = userEvent.setup();
    render(<Harness max={100} />);
    const input = screen.getByLabelText("Amount");
    await user.click(screen.getByRole("button", { name: "reset" }));
    expect(input).toHaveValue(42);
    await user.clear(input);
    await user.type(input, "250");
    expect(screen.getByTestId("value")).toHaveTextContent("100");
    await user.tab();
    expect(input).toHaveValue(100);
  });
});
