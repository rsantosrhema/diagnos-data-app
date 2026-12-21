import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("layout do portal /r", () => {
  it("declara noindex, nofollow para toda a subárvore /r (NOIDX-01)", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("não herda o canonical da landing (IDX-11)", () => {
    expect(metadata.alternates).toEqual({ canonical: null });
  });
});
