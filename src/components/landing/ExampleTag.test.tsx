// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExampleTag } from "./ExampleTag";

describe("ExampleTag (PREV-04)", () => {
  it("mostra o texto Exemplo ilustrativo", () => {
    render(<ExampleTag />);
    expect(screen.getByText("Exemplo ilustrativo")).toBeTruthy();
  });
});
