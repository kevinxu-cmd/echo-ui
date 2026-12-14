import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WorkflowGraphThumbnail } from "./workflow-graph-thumbnail";
import type { WorkflowGraphShape } from "./workflow-graph-thumbnail-layout";

function shape(types: string[], edges: number[][]): WorkflowGraphShape {
  return { nodes: types.map((type) => ({ type })), edges };
}

describe("WorkflowGraphThumbnail", () => {
  it("renders nothing when the API sent no shape", () => {
    // Legacy rows and over-cap graphs both arrive as null; the card just drops
    // the band rather than reserving an empty one.
    const { container } = render(<WorkflowGraphThumbnail shape={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps a tall graph inside the fixed band", () => {
    // Six parallel branches at full pitch would overflow 44px; the pitch
    // compresses instead of the drawing scaling down.
    const wide = shape(
      ["trigger", "agent", "agent", "agent", "agent", "agent", "agent"],
      [
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
        [0, 5],
        [0, 6],
      ],
    );
    const { container } = render(<WorkflowGraphThumbnail shape={wide} />);
    const ys = [...container.querySelectorAll("rect")].map((r) => Number(r.getAttribute("y")));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(44);
  });
});
