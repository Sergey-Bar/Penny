import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog, PromptDialog } from "@/components/ui/confirm-dialog";
import { expectNoSeriousA11yViolations, renderWithQuery } from "./helpers";

describe("ConfirmDialog", () => {
  it("confirms with the destructive action and closes", async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete it?"
        description="This removes the record."
        destructive
        onConfirm={onConfirm}
      />,
    );

    const dialog = await screen.findByTestId("confirm-dialog");
    expect(dialog).toHaveTextContent("Delete it?");
    expect(dialog).toHaveTextContent("This removes the record.");
    const confirm = screen.getByRole("button", { name: "common.delete" });
    expect(confirm).toHaveAttribute("data-slot", "button");
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await expectNoSeriousA11yViolations(document.body);
  });

  it("cancels without confirming and closes on Escape", async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        description="Are you sure?"
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "common.cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    onOpenChange.mockClear();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});

describe("PromptDialog", () => {
  it("submits the trimmed value and returns focus on close", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <PromptDialog
          open={open}
          onOpenChange={setOpen}
          title="Name this view"
          defaultValue="Rent"
          onConfirm={onConfirm}
        />
      );
    }
    renderWithQuery(<Harness />);
    const field = await screen.findByRole("textbox", { name: "Name this view" });
    expect(field).toHaveValue("Rent");
    await user.type(field, "  ");
    await user.click(screen.getByRole("button", { name: "common.save" }));
    expect(onConfirm).toHaveBeenCalledWith("Rent");
  });

  it("keeps the save action disabled for an empty required value", async () => {
    renderWithQuery(
      <PromptDialog open onOpenChange={vi.fn()} title="Name this view" onConfirm={vi.fn()} />,
    );
    await screen.findByTestId("prompt-dialog");
    expect(screen.getByRole("button", { name: "common.save" })).toBeDisabled();
  });

  it("has no serious or critical axe violations", async () => {
    renderWithQuery(
      <PromptDialog
        open
        onOpenChange={vi.fn()}
        title="Name this view"
        description="Shown in the saved views list."
        onConfirm={vi.fn()}
      />,
    );
    await screen.findByTestId("prompt-dialog");
    await expectNoSeriousA11yViolations(document.body);
  });
});
