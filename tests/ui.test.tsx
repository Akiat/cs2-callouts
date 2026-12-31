import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { getMapById } from "../src/data/maps";
import { applyRepereMode } from "../src/data/repere";
import { generateFixedRound } from "../src/domain/rounds";
import { findCalloutsAtPoint, pointInZone, zoneBounds, zoneCenter } from "../src/domain/geometry";

function mockRect() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 1000,
    bottom: 1000,
    width: 1000,
    height: 1000,
    toJSON: () => ({}),
  } as DOMRect);
}

function clickMapAt(x: number, y: number) {
  fireEvent.click(screen.getByTestId("radar-map"), { clientX: x * 10, clientY: y * 10 });
}

async function clickButton(testId: string) {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId));
  });
}

function pointInside(callout: ReturnType<typeof getMapById> extends undefined ? never : NonNullable<ReturnType<typeof getMapById>>["callouts"][number]) {
  const bounds = zoneBounds(callout.zone);
  for (let row = 1; row < 12; row++) {
    for (let col = 1; col < 12; col++) {
      const point = {
        x: bounds.left + (bounds.width * col) / 12,
        y: bounds.top + (bounds.height * row) / 12,
      };
      if (pointInZone(callout.zone, point)) return point;
    }
  }
  return zoneCenter(callout.zone);
}

function scoreValue(): string {
  return screen.getByTestId("score-value").textContent ?? "";
}

function questionText(): string {
  return screen.getByTestId("question-chip").textContent ?? "";
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(
    "cs2-callouts-trainer:v1",
    JSON.stringify({
      version: 1,
      settings: {
        lastMapId: null,
        lastMode: "classic",
        lastDirection: "both",
        classicCount: 10,
        reverseCount: 40,
        language: "en",
      },
      lifetime: {},
      records: {},
      activeMastery: null,
    }),
  );
  mockRect();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("classic mode", () => {
  it("validates a click, reveals a miss and unlocks Next after the short delay", async () => {
    render(<App />);
    await clickButton("map-mirage");

    const mirage = getMapById("mirage")!;
    const targetName = screen.getByTestId("prompt-name").textContent!;
    const target = mirage.callouts.find((callout) => callout.name === targetName)!;
    const center = pointInside(target);

    await act(async () => {
      clickMapAt(center.x, center.y);
    });
    expect(screen.getByText("In the zone")).toBeInTheDocument();
    expect(scoreValue()).toBe("1");
    expect(screen.queryByText("Streak")).not.toBeInTheDocument();
    expect(screen.queryByText("Accuracy")).not.toBeInTheDocument();
    expect(document.querySelector(".stage-hud .score-box")).not.toBeNull();
    expect(document.querySelector(".panel-mode-pill")).toBeNull();

    await clickButton("next-button");
    const nextTargetName = screen.getByTestId("prompt-name").textContent!;
    expect(nextTargetName).toBeTruthy();

    vi.useFakeTimers();
    await act(async () => {
      clickMapAt(2, 2);
    });
    expect(screen.getByText("Wrong zone")).toBeInTheDocument();
    expect(screen.getByText(`Correct zone: ${nextTargetName}`)).toBeInTheDocument();
    expect(screen.getByTestId("next-button")).toBeDisabled();
    expect(scoreValue()).toBe("1");

    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByTestId("next-button")).toBeEnabled();
  });

  it("names the zone clicked on a wrong answer and flags clicks outside every zone", async () => {
    const mirage = getMapById("mirage")!;
    render(<App />);
    await clickButton("map-mirage");

    const targetName = screen.getByTestId("prompt-name").textContent!;
    const target = mirage.callouts.find((callout) => callout.name === targetName)!;
    let wrongPoint: { x: number; y: number } | null = null;
    for (const callout of mirage.callouts) {
      if (callout.id === target.id) continue;
      const bounds = zoneBounds(callout.zone);
      for (let row = 1; row < 20 && !wrongPoint; row++) {
        for (let col = 1; col < 20 && !wrongPoint; col++) {
          const point = {
            x: bounds.left + (bounds.width * col) / 20,
            y: bounds.top + (bounds.height * row) / 20,
          };
          if (pointInZone(callout.zone, point) && !pointInZone(target.zone, point)) {
            wrongPoint = point;
          }
        }
      }
      if (wrongPoint) break;
    }
    expect(wrongPoint).not.toBeNull();
    const clickedZone = findCalloutsAtPoint(mirage, wrongPoint!)[0];
    expect(clickedZone).toBeTruthy();
    vi.useFakeTimers();
    await act(async () => {
      clickMapAt(wrongPoint!.x, wrongPoint!.y);
    });
    const feedback = screen.getByRole("status");
    expect(within(feedback).getByText("Wrong zone")).toBeInTheDocument();
    expect(within(feedback).getByText("You clicked")).toBeInTheDocument();
    expect(within(feedback).getByText(clickedZone.name, { selector: ".feedback-row.is-bad .feedback-row-name" })).toBeInTheDocument();
    expect(within(feedback).getByText(clickedZone.description!.en)).toBeInTheDocument();
    expect(document.querySelector(".zone-clicked.is-miss")).not.toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    await clickButton("next-button");
    const nextTargetName = screen.getByTestId("prompt-name").textContent!;
    let outside: { x: number; y: number } | null = null;
    for (let y = 1; y < 100 && !outside; y += 2) {
      for (let x = 1; x < 100 && !outside; x += 2) {
        const point = { x, y };
        if (findCalloutsAtPoint(mirage, point).length === 0) outside = point;
      }
    }
    expect(outside).not.toBeNull();
    expect(nextTargetName).toBeTruthy();
    await act(async () => {
      clickMapAt(outside!.x, outside!.y);
    });
    const wrongFeedback = screen.getByRole("status");
    expect(within(wrongFeedback).getByText("Wrong zone")).toBeInTheDocument();
    expect(within(wrongFeedback).getByText("Your click is outside any zone.")).toBeInTheDocument();
    expect(wrongFeedback.querySelector(".feedback-row.is-bad.is-outside")).not.toBeNull();
  });

  it("lets the player choose a custom question count or train all callouts", async () => {
    render(<App />);
    expect(screen.getByTestId("question-count")).toHaveValue(10);
    fireEvent.change(screen.getByTestId("question-count"), { target: { value: "3" } });
    expect(screen.getByTestId("question-count")).toHaveValue(3);
    await clickButton("map-mirage");
    expect(questionText()).toBe("Question 1 / 3");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Maps & modes" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("question-count-all"));
    });
    await clickButton("map-mirage");
    expect(questionText()).toBe("Question 1 / 53");
  });

  it("removes the zone flash hint control and still completes and restarts a round", async () => {
    vi.useFakeTimers();
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("map-mirage"));
    });
    expect(screen.queryByTestId("hint-button")).not.toBeInTheDocument();
    expect(screen.queryByText("Flash the zones")).not.toBeInTheDocument();

    for (let index = 0; index < 10; index++) {
      await act(async () => {
        fireEvent.click(screen.getByTestId("skip-button"));
      });
      await act(async () => {
        fireEvent.click(screen.getByTestId("next-button"));
      });
    }
    expect(screen.getByRole("heading", { name: "Session complete." })).toBeInTheDocument();
    expect(screen.getByTestId("completion-accuracy")).toHaveTextContent("0%");
    expect(screen.getByTestId("completion-score")).toHaveTextContent("0");
    expect(screen.getByTestId("completion-questions")).toHaveTextContent("10");
    expect(screen.getByTestId("completion-mistakes")).toHaveTextContent("10");
    expect(screen.queryByText("Best streak")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("restart-button"));
    });
    expect(screen.queryByTestId("hint-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("skip-button")).toBeInTheDocument();
  });
});

describe("FR PRO mode", () => {
  it("toggles French callout names in prompts and explore, and accepts them in reverse", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<App />);
    const frPro = screen.getByTestId("callout-set-fr-pro");
    expect(frPro).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("map-ancient")).not.toHaveTextContent("English only");

    await clickButton("callout-set-fr-pro");
    expect(frPro).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("map-ancient")).toHaveTextContent("English only");
    expect(screen.getByTestId("map-mirage")).not.toHaveTextContent("English only");
    const stored = JSON.parse(window.localStorage.getItem("cs2-callouts-trainer:v1")!);
    expect(stored.settings.repere).toBe(true);

    await clickButton("tab-explore");
    await clickButton("map-mirage");
    await act(async () => {
      clickMapAt(53, 63);
    });
    expect(screen.getByText("ESCALIER", { selector: ".result-name" })).toBeInTheDocument();

    const cache = getMapById("cache")!;
    const round = generateFixedRound(cache, "zone-to-callout", 40, () => 0);
    const target = applyRepereMode(cache, true).callouts.find(
      (callout) => callout.id === round[0].calloutId,
    )!;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Maps & modes" }));
    });
    await clickButton("tab-reverse");
    await clickButton("map-cache");
    fireEvent.change(screen.getByTestId("answer-input"), { target: { value: target.name } });
    await act(async () => {
      fireEvent.submit(screen.getByTestId("answer-input").closest("form")!);
    });
    expect(screen.getByText("Correct")).toBeInTheDocument();
  });

  it.each(["classic", "mastery"])("keeps a playable question when toggled during a %s session", async (mode) => {
    // Starts on the last default callout, which has no FR PRO counterpart.
    const random = vi.spyOn(Math, "random").mockReturnValue(0.999);
    render(<App />);
    await clickButton(`tab-${mode}`);
    await clickButton("map-nuke");
    random.mockReturnValue(0);
    const names = applyRepereMode(getMapById("nuke")!, true).callouts.map((c) => c.name);

    await clickButton("repere-toggle");
    expect(names).toContain(screen.getByTestId("prompt-name").textContent);

    await act(async () => {
      clickMapAt(1, 99);
    });
    expect(screen.getByText("Wrong zone")).toBeInTheDocument();
  });
});

describe("auto advance", () => {
  it("moves to the next question after a correct answer only when enabled", async () => {
    vi.useFakeTimers();
    render(<App />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("map-mirage"));
    });

    const toggle = screen.getByTestId("auto-next-toggle");
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    const stored = JSON.parse(window.localStorage.getItem("cs2-callouts-trainer:v1")!);
    expect(stored.settings.autoAdvance).toBe(true);

    const mirage = getMapById("mirage")!;
    const target = mirage.callouts.find((callout) => callout.name === screen.getByTestId("prompt-name").textContent)!;
    const point = pointInside(target);
    await act(async () => {
      clickMapAt(point.x, point.y);
    });
    expect(screen.getByText("In the zone")).toBeInTheDocument();
    expect(questionText()).toBe("Question 1 / 10");

    await act(async () => {
      vi.advanceTimersByTime(1199);
    });
    expect(questionText()).toBe("Question 1 / 10");
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(questionText()).toBe("Question 2 / 10");

    await act(async () => {
      fireEvent.click(screen.getByTestId("skip-button"));
    });
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    expect(questionText()).toBe("Question 2 / 10");
  });
});

describe("reverse mode", () => {
  it("runs 40 questions, accepts typed answers with Enter and reveals mistakes", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const cache = getMapById("cache")!;
    const expected = generateFixedRound(cache, "zone-to-callout", 40, () => 0);

    render(<App />);
    await clickButton("tab-reverse");
    await clickButton("map-cache");

    expect(questionText()).toBe("Question 1 / 40");
    expect(screen.getByTestId("radar-map").querySelector(".zone-target")).not.toBeNull();

    const firstTarget = cache.callouts.find((callout) => callout.id === expected[0].calloutId)!;
    const input = screen.getByTestId("answer-input");
    fireEvent.change(input, { target: { value: `  ${firstTarget.name.toUpperCase()}  ` } });
    await act(async () => {
      fireEvent.submit(input.closest("form")!);
    });
    expect(screen.getByText("Correct")).toBeInTheDocument();
    expect(scoreValue()).toBe("1");

    await act(async () => {
      fireEvent.keyDown(window, { key: "Enter" });
    });
    expect(questionText()).toBe("Question 2 / 40");

    const secondTarget = cache.callouts.find((callout) => callout.id === expected[1].calloutId)!;
    const secondInput = screen.getByTestId("answer-input");
    fireEvent.change(secondInput, { target: { value: "definitely wrong" } });
    await act(async () => {
      fireEvent.submit(secondInput.closest("form")!);
    });
    expect(screen.getByText("Not quite")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`Correct answer: ${secondTarget.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`))).toBeInTheDocument();
    const answerRow = document.querySelector(".feedback-row.is-good") as HTMLElement;
    expect(within(answerRow).getByText(secondTarget.name)).toBeInTheDocument();
    expect(screen.getByTestId("next-button")).toBeEnabled();

    await clickButton("next-button");
    await clickButton("skip-button");
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    expect(scoreValue()).toBe("1");
    expect(questionText()).toBe("Question 3 / 40");
    expect(screen.queryByText("Accuracy")).not.toBeInTheDocument();
  });

  it("accepts a curated alias", async () => {
    const mirage = getMapById("mirage")!;
    let chosenSeed = 0;
    let chosenRound = generateFixedRound(mirage, "zone-to-callout", 40, () => 0);
    for (let seed = 1; seed < 300; seed++) {
      let state = seed >>> 0;
      const rng = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x1_0000_0000;
      };
      const round = generateFixedRound(mirage, "zone-to-callout", 40, rng);
      const first = mirage.callouts.find((callout) => callout.id === round[0].calloutId)!;
      if (first.aliases.length > 0) {
        chosenSeed = seed;
        chosenRound = round;
        break;
      }
    }
    expect(chosenSeed).toBeGreaterThan(0);
    let state = chosenSeed >>> 0;
    vi.spyOn(Math, "random").mockImplementation(() => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x1_0000_0000;
    });

    const first = mirage.callouts.find((callout) => callout.id === chosenRound[0].calloutId)!;
    render(<App />);
    await clickButton("tab-reverse");
    await clickButton("map-mirage");
    fireEvent.change(screen.getByTestId("answer-input"), { target: { value: `  ${first.aliases[0].toUpperCase()}  ` } });
    await act(async () => {
      fireEvent.submit(screen.getByTestId("answer-input").closest("form")!);
    });
    expect(screen.getByText("Correct")).toBeInTheDocument();
    expect(screen.getByText(/Accepted alias/)).toBeInTheDocument();
  });
});

describe("mastery mode", () => {
  it("trains both directions, resumes after reload and completes only after all are mastered", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const cache = getMapById("cache")!;
    const total = cache.callouts.length;
    const { unmount } = render(<App />);

    await clickButton("tab-mastery");
    expect(screen.queryByTestId("direction-both")).not.toBeInTheDocument();
    expect(screen.getByTestId("mastery-order-mixed")).toHaveAttribute("aria-pressed", "true");
    await clickButton("mastery-order-sequential");
    expect(screen.getByTestId("mastery-order-sequential")).toHaveAttribute("aria-pressed", "true");
    const modeCard = screen.getByTestId("mode-option-mastery");
    expect(modeCard).toHaveAttribute("aria-pressed", "true");
    await clickButton("map-cache");

    expect(screen.getByTestId("mastery-count")).toHaveTextContent(`0/${total}`);

    const currentQuestion = () => {
      const raw = window.localStorage.getItem("cs2-callouts-trainer:v1");
      return JSON.parse(raw!).activeMastery.currentQuestion as {
        calloutId: string;
        direction: "callout-to-zone" | "zone-to-callout";
      };
    };

    const answerCurrent = async () => {
      const question = currentQuestion();
      const callout = cache.callouts.find((entry) => entry.id === question.calloutId)!;
      if (question.direction === "callout-to-zone") {
        const point = pointInside(callout);
        await act(async () => {
          clickMapAt(point.x, point.y);
        });
        expect(screen.getByText("In the zone")).toBeInTheDocument();
      } else {
        const input = screen.getByTestId("answer-input");
        fireEvent.change(input, { target: { value: callout.name } });
        await act(async () => {
          fireEvent.submit(input.closest("form")!);
        });
        expect(screen.getByText("Correct")).toBeInTheDocument();
      }
      await clickButton("next-button");
    };

    await answerCurrent();
    await answerCurrent();
    expect(scoreValue()).toBe("2");
    expect(screen.getByTestId("mastery-mistakes")).toHaveTextContent("0");

    unmount();
    const second = render(<App />);
    expect(screen.getByTestId("map-cache")).toHaveTextContent("Resume");
    await clickButton("map-cache");
    expect(scoreValue()).toBe("2");

    for (let index = 2; index < total * 2; index++) {
      await answerCurrent();
    }

    expect(screen.getByRole("heading", { name: "Map mastered." })).toBeInTheDocument();
    expect(screen.getByText(`${total}/${total} callouts mastered`)).toBeInTheDocument();
    expect(screen.getByTestId("completion-accuracy")).toHaveTextContent("100%");
    expect(screen.getByTestId("completion-score")).toHaveTextContent(String(total * 2));
    expect(screen.getByTestId("completion-questions")).toHaveTextContent(String(total * 2));
    expect(screen.getByTestId("completion-mistakes")).toHaveTextContent("0");
    expect(screen.queryByText("Best streak")).not.toBeInTheDocument();
    expect(screen.getByText("Questions answered")).toBeInTheDocument();
    expect(screen.getByText("Total time")).toBeInTheDocument();
    expect(screen.getByTestId("restart-button")).toBeInTheDocument();
    expect(screen.getByTestId("change-map-button")).toBeInTheDocument();
    second.unmount();
  });
});

describe("explore mode", () => {
  it("shows callouts under the click and reports empty spots", async () => {
    render(<App />);
    await clickButton("tab-explore");
    await clickButton("map-mirage");
    expect(screen.getByText("Click a spot.")).toBeInTheDocument();

    await act(async () => {
      clickMapAt(53, 63);
    });
    const result = screen.getByText("Callout at this spot").closest(".explore-result")!;
    expect(within(result as HTMLElement).getByText("Stairs")).toBeInTheDocument();
    expect(within(result as HTMLElement).getByText("A Stairs")).toBeInTheDocument();
    expect(within(result as HTMLElement).getByText("Also called:")).toBeInTheDocument();
    expect(screen.queryByText("Click a spot.")).not.toBeInTheDocument();
    expect(screen.getByText("Stairs", { selector: ".history-list li" })).toBeInTheDocument();

    await act(async () => {
      clickMapAt(2, 98);
    });
    expect(screen.getByText("No callout here")).toBeInTheDocument();
    expect(screen.queryByText("No callout here")?.closest(".explore-result")).not.toBeNull();

    await clickButton("explore-close");
    expect(screen.getByText("Click a spot.")).toBeInTheDocument();
    expect(screen.queryByText("Callout at this spot")).not.toBeInTheDocument();
  });

  it("shows the hovered zone name on the map in explore mode only", async () => {
    render(<App />);
    await clickButton("tab-explore");
    await clickButton("map-mirage");

    const radar = screen.getByTestId("radar-map");
    await act(async () => {
      fireEvent.mouseMove(radar, { clientX: 53 * 10, clientY: 63 * 10 });
    });
    expect(document.querySelector(".zone-label-hover")).toHaveTextContent("Stairs");
    await act(async () => {
      fireEvent.mouseLeave(radar);
    });
    expect(document.querySelector(".zone-label-hover")).toBeNull();

    await clickButton("tab-classic");
    await act(async () => {
      fireEvent.mouseMove(screen.getByTestId("radar-map"), { clientX: 53 * 10, clientY: 63 * 10 });
    });
    expect(document.querySelector(".zone-label-hover")).toBeNull();
  });

  it("shows only the smallest overlapping zone with its description", async () => {
    render(<App />);
    await clickButton("tab-explore");
    await clickButton("map-anubis");
    await act(async () => {
      clickMapAt(48.22, 57.57);
    });
    const bridge = getMapById("anubis")!.callouts.find((callout) => callout.name === "Bridge")!;
    expect(screen.getByText("Bridge", { selector: ".result-name" })).toBeInTheDocument();
    expect(screen.getByText(bridge.description!.en)).toBeInTheDocument();
    expect(screen.queryByText("Water")).not.toBeInTheDocument();
    expect(screen.queryByText(/Also inside this spot/)).not.toBeInTheDocument();
    expect(document.querySelector(".result-secondary")).toBeNull();
    expect(document.querySelector(".zone-explore-secondary")).toBeNull();
  });
});

describe("mode switching", () => {
  it("switches mode on the same map without reloading and keeps explore/map state in the app", async () => {
    render(<App />);
    await clickButton("map-mirage");
    expect(screen.getByTestId("radar-map")).toBeInTheDocument();

    await clickButton("tab-mastery");
    expect(screen.getByTestId("mastery-count")).toBeInTheDocument();
    expect(screen.getByText("Mirage", { selector: ".panel-map" })).toBeInTheDocument();

    await clickButton("tab-explore");
    expect(screen.getByText("Click a spot.")).toBeInTheDocument();
    expect(screen.getByText("Mirage", { selector: ".panel-map" })).toBeInTheDocument();

    await clickButton("tab-classic");
    expect(questionText()).toBe("Question 1 / 10");
    expect(screen.getByText("Mirage", { selector: ".panel-map" })).toBeInTheDocument();
  });
});

describe("localization", () => {
  it("defaults to English and switches to French from the header", async () => {
    window.localStorage.clear();
    render(<App />);
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByText("Master every")).toBeInTheDocument();
    expect(screen.queryByText("Trainer")).not.toBeInTheDocument();
    expect(screen.getByText("Callout trainer · 9 maps · 452 zones")).toBeInTheDocument();
    expect(within(screen.getByTestId("mode-option-classic")).getByText("Classic")).toBeInTheDocument();
    expect(screen.getByText("Questions per round")).toBeInTheDocument();
    expect(screen.getByTestId("language-toggle")).toHaveTextContent("FR");

    await clickButton("map-mirage");
    expect(screen.getByText("Where is")).toBeInTheDocument();
    expect(screen.getByTestId("skip-button")).toHaveTextContent("Skip & reveal");
    expect(screen.getByRole("button", { name: "Maps & modes" })).toBeInTheDocument();

    await clickButton("language-toggle");
    expect(document.documentElement.lang).toBe("fr");
    expect(screen.getByTestId("language-toggle")).toHaveTextContent("EN");
    expect(screen.getByText("Où est")).toBeInTheDocument();
    expect(screen.getByTestId("skip-button")).toHaveTextContent("Passer et voir");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cartes & modes" }));
    });
    expect(screen.getByText("Maîtrise tous les")).toBeInTheDocument();
    expect(screen.getByText("Questions par manche")).toBeInTheDocument();
    expect(within(screen.getByTestId("mode-option-classic")).getByText("Classique")).toBeInTheDocument();
  });
});


describe("header map selector", () => {
  it("switches maps on desktop while staying in the current mode", async () => {
    render(<App />);
    expect(screen.queryByTestId("map-select")).not.toBeInTheDocument();

    await clickButton("map-mirage");
    const select = screen.getByTestId("map-select");
    expect(select).toHaveValue("mirage");

    await act(async () => {
      fireEvent.change(select, { target: { value: "nuke" } });
    });
    expect(screen.getByTestId("map-select")).toHaveValue("nuke");
    expect(screen.getByText("Nuke", { selector: ".panel-map" })).toBeInTheDocument();
    expect(questionText()).toBe("Question 1 / 10");

    await clickButton("nav-records");
    expect(screen.queryByTestId("map-select")).not.toBeInTheDocument();
  });
});

describe("records page", () => {
  it("shows best score, accuracy and time per map and per mode", async () => {
    render(<App />);
    fireEvent.change(screen.getByTestId("question-count"), { target: { value: "3" } });
    await clickButton("map-mirage");

    const mirage = getMapById("mirage")!;
    const target = mirage.callouts.find((callout) => callout.name === screen.getByTestId("prompt-name").textContent)!;
    const point = pointInside(target);
    await act(async () => {
      clickMapAt(point.x, point.y);
    });
    expect(scoreValue()).toBe("1");
    await clickButton("next-button");
    await clickButton("skip-button");
    await clickButton("next-button");
    await clickButton("skip-button");
    await clickButton("next-button");

    expect(screen.getByRole("heading", { name: "Session complete." })).toBeInTheDocument();
    expect(screen.getByTestId("completion-accuracy")).toHaveTextContent("33%");
    expect(screen.getByTestId("completion-score")).toHaveTextContent("1");

    await clickButton("nav-records");
    expect(screen.getByRole("heading", { name: "Records" })).toBeInTheDocument();
    const classicRow = screen.getByTestId("record-mirage-classic");
    expect(classicRow).toHaveTextContent("Classic");
    expect(classicRow).toHaveTextContent("Runs: 1");
    expect(classicRow).toHaveTextContent("1");
    expect(classicRow).toHaveTextContent("33%");
    expect(classicRow).toHaveTextContent("0:00");

    const reverseRow = screen.getByTestId("record-mirage-reverse");
    expect(reverseRow).toHaveTextContent("No run yet");
    expect(reverseRow).toHaveTextContent("—");
    expect(screen.getByTestId("record-card-inferno")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("language-toggle"));
    });
    expect(screen.getByRole("heading", { name: "Records" })).toBeInTheDocument();
    expect(screen.getByTestId("record-mirage-classic")).toHaveTextContent("Manches : 1");
  });

  it("exposes modes, records and language from the compact mobile menu", async () => {
    render(<App />);
    await clickButton("mobile-menu-toggle");
    expect(screen.getByTestId("mobile-menu")).toBeInTheDocument();
    await clickButton("mobile-tab-mastery");
    expect(screen.getByTestId("mode-option-mastery")).toHaveAttribute("aria-pressed", "true");
    await clickButton("mobile-menu-toggle");
    await clickButton("mobile-nav-records");
    expect(screen.getByRole("heading", { name: "Records" })).toBeInTheDocument();
    await clickButton("mobile-menu-toggle");
    await clickButton("mobile-language-toggle");
    expect(document.documentElement.lang).toBe("fr");
  });
});

describe("session reset", () => {
  it("restarts the current round from the HUD reset icon", async () => {
    render(<App />);
    await clickButton("map-mirage");

    const mirage = getMapById("mirage")!;
    const target = mirage.callouts.find((callout) => callout.name === screen.getByTestId("prompt-name").textContent)!;
    const point = pointInside(target);
    await act(async () => {
      clickMapAt(point.x, point.y);
    });
    expect(screen.getByText("In the zone")).toBeInTheDocument();
    expect(scoreValue()).toBe("1");

    await clickButton("reset-button");
    expect(scoreValue()).toBe("0");
    expect(questionText()).toBe("Question 1 / 10");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByTestId("prompt-name")).toBeInTheDocument();
  });
});

describe("map board tone", () => {
  it("toggles the map preview between light and dark from the main page", async () => {
    render(<App />);
    const toggle = screen.getByTestId("map-tone-toggle");
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(toggle).toHaveTextContent("Light");
    expect(document.documentElement.dataset.mapBoard).toBe("light");

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(toggle).toHaveTextContent("Dark");
    expect(document.documentElement.dataset.mapBoard).toBe("dark");
    const stored = JSON.parse(window.localStorage.getItem("cs2-callouts-trainer:v1")!);
    expect(stored.settings.mapBoard).toBe("dark");

    await clickButton("map-mirage");
    expect(document.documentElement.dataset.mapBoard).toBe("dark");
  });
});

describe("theme mode", () => {
  it("defaults to Tactical Light and syncs map tone when switching to Carbon HUD", async () => {
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("light");
    const toggle = screen.getByTestId("theme-toggle");
    expect(toggle).toHaveAttribute("aria-label", "Switch to dark mode");

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.dataset.mapBoard).toBe("dark");
    expect(screen.getByTestId("map-tone-toggle")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("theme-toggle")).toHaveAttribute("aria-label", "Switch to light mode");
    const stored = JSON.parse(window.localStorage.getItem("cs2-callouts-trainer:v1")!);
    expect(stored.settings.theme).toBe("dark");
    expect(stored.settings.mapBoard).toBe("dark");

    await act(async () => {
      fireEvent.click(screen.getByTestId("map-tone-toggle"));
    });
    expect(document.documentElement.dataset.mapBoard).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await act(async () => {
      fireEvent.click(screen.getByTestId("theme-toggle"));
    });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.mapBoard).toBe("light");
  });
});
