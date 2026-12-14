import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { computeStats } from "./selectors";
import { StatCards } from "./stat-cards";
import type { Member } from "./types";

function member(id: string, over: Partial<Member> = {}): Member {
  return { id, firstName: id, lastName: "", email: `${id}@northwind.io`, role: "member", status: "active", teamIds: [], joinedAt: 0, ...over };
}

describe("StatCards", () => {
  it("counts admins and pending invites as members, but not deactivated people", () => {
    const people = [
      member("ada"),
      member("grace"),
      member("sam", { role: "admin" }),
      member("alan", { status: "invited" }),
      member("edsger", { status: "deactivated" }),
    ];
    render(<StatCards stats={computeStats(people, [])} />);
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("1 pending invite")).toBeInTheDocument();
  });
});
