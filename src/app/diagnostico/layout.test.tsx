import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("layout de /diagnostico", () => {
  it("declara noindex, nofollow (IDX-02)", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("não declara canonical (IDX-02)", () => {
    expect(metadata.alternates).toEqual({ canonical: null });
  });
});
