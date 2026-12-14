import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Checkbox } from "../atoms/checkbox";
import { Input } from "../atoms/input";
import { Switch } from "../atoms/switch";
import { Textarea } from "../atoms/textarea";
import { Field, FieldLabel } from "./field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

describe("Field", () => {
  it("names its control with the label, so clicking the label focuses it", async () => {
    render(
      <Field label="Workspace name">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Workspace name" });
    await userEvent.setup().click(screen.getByText("Workspace name"));
    expect(input).toHaveFocus();
  });

  it("describes the control with its help text, then its error", () => {
    render(
      <Field label="Prefix" description="Only keys under this path are read." error="Use a path without spaces.">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Prefix" });
    expect(input).toHaveAccessibleDescription("Only keys under this path are read. Use a path without spaces.");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });

  it("is not invalid, and describes nothing extra, while there is no error", () => {
    render(
      <Field label="Endpoint" description="Leave empty for AWS.">
        <Input />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Endpoint" });
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveAccessibleDescription("Leave empty for AWS.");
  });

  it("marks a required control without reading the asterisk as part of its name", () => {
    render(
      <Field label="Name" required>
        <Textarea />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-required", "true");
  });

  it("reads an optional field's marker after its label", () => {
    render(
      <Field label="Prefix" optional>
        <Input />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: "Prefix Optional" })).toBeInTheDocument();
  });

  it("keeps the control's own id and description", () => {
    render(
      <>
        <p id="outside">Shared hint.</p>
        <Field label="Email" error="Enter a valid email.">
          <input id="email" aria-describedby="outside" />
        </Field>
      </>,
    );
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAttribute("id", "email");
    expect(input).toHaveAccessibleDescription("Shared hint. Enter a valid email.");
  });

  it("wires a compound control through a render function", () => {
    render(
      <Field label="Role" description="Admins can invite people.">
        {(control) => (
          <Select defaultValue="member">
            <SelectTrigger {...control}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="member">Member</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>,
    );
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveAccessibleDescription("Admins can invite people.");
  });

  it("names and describes a Switch from the label and help, and the label flips it", async () => {
    function Row() {
      const [on, setOn] = useState(false);
      return (
        <Field layout="inline" label="Email alerts" description="A digest when a run fails.">
          <Switch on={on} onChange={setOn} />
        </Field>
      );
    }
    render(<Row />);
    const user = userEvent.setup();
    const toggle = screen.getByRole("switch", { name: "Email alerts" });
    expect(toggle).toHaveAccessibleDescription("A digest when a run fails.");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByText("Email alerts"));
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("names, describes and flags a Checkbox, and the label checks it", async () => {
    function Terms() {
      const [checked, setChecked] = useState(false);
      return (
        <Field
          layout="inline"
          label="Accept the data terms"
          description="Required before the first import."
          error={checked ? undefined : "Accept the terms to continue."}
          required
        >
          <Checkbox checked={checked} onChange={() => setChecked((value) => !value)} />
        </Field>
      );
    }
    render(<Terms />);
    const user = userEvent.setup();
    // The asterisk is decorative, so it is not part of the name.
    const checkbox = screen.getByRole("checkbox", { name: "Accept the data terms" });
    expect(checkbox).toHaveAccessibleDescription("Required before the first import. Accept the terms to continue.");
    expect(checkbox).toHaveAttribute("aria-invalid", "true");
    expect(checkbox).toHaveAttribute("aria-required", "true");

    await user.click(screen.getByText("Accept the data terms"));
    expect(checkbox).toBeChecked();
    expect(checkbox).not.toHaveAttribute("aria-invalid");
    expect(checkbox).toHaveAccessibleDescription("Required before the first import.");
  });

  it("lets a Checkbox's own aria-label win over the label, as on any control", () => {
    render(
      <Field label="Select all">
        <Checkbox checked={false} onChange={() => {}} ariaLabel="Select all 12 members" />
      </Field>,
    );
    expect(screen.getByRole("checkbox", { name: "Select all 12 members" })).toBeInTheDocument();
  });
});

describe("FieldLabel", () => {
  it("labels a control on its own", () => {
    render(
      <>
        <FieldLabel htmlFor="team">Team</FieldLabel>
        <Input id="team" />
      </>,
    );
    expect(screen.getByRole("textbox", { name: "Team" })).toBeInTheDocument();
  });
});
