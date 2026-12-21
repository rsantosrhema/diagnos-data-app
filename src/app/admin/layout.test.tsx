import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("layout de /admin", () => {
  it("declara noindex, nofollow (IDX-01)", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("não declara canonical (IDX-01)", () => {
    expect(metadata.alternates).toEqual({ canonical: null });
  });
});
