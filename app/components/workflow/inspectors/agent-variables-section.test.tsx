// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AgentVariablesSection, RequiredInfoSection } from "./agent-variables-section";

function Harness() {
  const [items, setItems] = useState<string[]>([]);
  return <RequiredInfoSection items={items} onChange={setItems} />;
}

afterEach(cleanup);

describe("RequiredInfoSection", () => {
  it("adds the typed item on Enter and clears the box", () => {
    render(<Harness />);
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Tax code" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("Tax code")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("ignores the Enter that commits an IME composition", () => {
    render(<Harness />);
    const input = screen.getByRole("textbox");
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: "公司名稱" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.compositionEnd(input);
    expect(input).toHaveValue("公司名稱");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("公司名稱")).toBeInTheDocument();
    expect(input).toHaveValue("");
  });
});

describe("AgentVariablesSection", () => {
  it("draws each input as a field filled at run, explains itself behind (i), and removes", () => {
    function VariablesHarness() {
      const [items, setItems] = useState(["Order number"]);
      return <AgentVariablesSection variables={items} onChange={setItems} />;
    }
    render(<VariablesHarness />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Order numberFilled at run");
    expect(screen.getByRole("button", { name: "About Run inputs" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove Order number" }));
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});
