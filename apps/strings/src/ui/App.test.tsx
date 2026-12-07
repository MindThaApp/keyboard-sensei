import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App";

describe("App shell", () => {
  it("opens on the tuner and switches to the course and progress", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Violin tuner" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Learn/ }));
    expect(screen.getByRole("heading", { name: "Course" })).toBeTruthy();
    expect(screen.getAllByText(/Meet your violin/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Progress/ }));
    expect(screen.getByRole("heading", { name: "Progress" })).toBeTruthy();
    cleanup();
  });
});
