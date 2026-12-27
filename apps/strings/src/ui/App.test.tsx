import { describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { loadSettings } from "../storage/store";
import { App } from "./App";

describe("App shell", () => {
  it("opens the next lesson from the tuner, shows its quiz and answers it", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Up next/ }));
    expect(screen.getByRole("heading", { name: /Meet your violin/ })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Play along" })).toHaveLength(3);
    const question = screen.getByRole("group", { name: "Which is the lowest-sounding string?" });
    fireEvent.click(within(question).getByRole("button", { name: "E" }));
    expect(within(question).getByText(/Not quite/)).toBeTruthy();
    fireEvent.click(within(question).getByRole("button", { name: "G" }));
    expect(within(question).getByText(/Correct/)).toBeTruthy();
    cleanup();
  });
  it("keeps a setting only once it is a valid number", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const a4 = screen.getByLabelText("Reference A4 (Hz)") as HTMLInputElement;
    fireEvent.change(a4, { target: { value: "4" } });
    expect(a4.value).toBe("4");
    fireEvent.change(a4, { target: { value: "442" } });
    fireEvent.blur(a4);
    expect(loadSettings().a4).toBe(442);
    fireEvent.change(a4, { target: { value: "999" } });
    fireEvent.blur(a4);
    expect(a4.value).toBe("450");
    cleanup();
  });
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
