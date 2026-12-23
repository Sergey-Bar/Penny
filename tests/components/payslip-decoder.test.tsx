import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PayslipDecoder } from "@/components/payslip/payslip-decoder";

describe("PayslipDecoder", () => {
  it("signs each amount by its kind, so the sample adds up, and flags a line that is off", () => {
    render(<PayslipDecoder />);
    expect(screen.getByText("payslip.reconciled")).toBeInTheDocument();
    fireEvent.change(screen.getAllByRole("textbox", { name: /lineAmount/ })[1], {
      target: { value: "2,900" },
    });
    expect(screen.queryByText("payslip.reconciled")).toBeNull();
  });

  it("adds and removes lines", () => {
    render(<PayslipDecoder />);
    const count = () => screen.getAllByRole("combobox").length;
    const before = count();
    fireEvent.click(screen.getByRole("button", { name: "payslip.addLine" }));
    expect(count()).toBe(before + 1);
    fireEvent.click(screen.getAllByRole("button", { name: /removeLine/ })[0]);
    expect(count()).toBe(before);
  });
});
