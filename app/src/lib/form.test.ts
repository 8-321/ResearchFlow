import { describe, expect, it } from "vitest";
import { datePreview, formStateFromPlan, initialFormState, toStructured, validateForm } from "./form";
import { makePlan } from "../test/fixtures";

describe("form model", () => {
  it("defaults every restrictive field to unrestricted", () => {
    const state = initialFormState();
    expect(state.dateMode).toBe("unrestricted");
    expect(state.literatureTypes).toEqual([]);
    expect(state.languages).toEqual([]);
    expect(state.exclusionText).toBe("");
    const payload = toStructured(state);
    expect(payload.date_mode).toBe("unrestricted");
    expect(payload.literature_types).toEqual([]);
    expect(payload.languages).toEqual([]);
  });

  it("requires a topic only when there is no natural-language input", () => {
    const state = initialFormState();
    expect(validateForm(state).topic).toBeTruthy();
    expect(validateForm(state, "帮我找摩擦纳米发电机的综述").topic).toBeUndefined();
  });

  it("renders last-5-years as explicit years", () => {
    const state = { ...initialFormState(), dateMode: "last_5" as const };
    expect(datePreview(state)).toMatch(/近5年（\d{4}–\d{4}，含当年）/);
  });

  it("round-trips a plan through the edit prefill mapper", () => {
    const plan = makePlan({
      scope: {
        date_range: { mode: "custom", start: 2022, end: 2026, display: "2022–2026 年" },
        publication_types: { mode: "custom", selected: ["review"], match: "any" },
        languages: { mode: "custom", selected: ["en"] },
        venue: { mode: "unrestricted", selected: [] },
        metrics: { mode: "disabled", scheme: "JCR", value: "", year: null },
        authors: { mode: "unrestricted", selected: [] },
        dimensions: { mode: "unrestricted", selected: [], origin: "unrestricted" },
        structured_snapshot: {
          topic: "纤维素基摩擦纳米发电机",
          object: "",
          dimensions: [],
          literature_types: ["review"],
          date_mode: "custom",
          date_start: 2022,
          date_end: 2026,
          languages: ["en"],
          venue: "",
          metrics_mode: "disabled",
          metrics_scheme: "JCR",
          metrics_value: "",
          metrics_year: null,
          authors: "",
          providers: ["OpenAlex"],
          fulltext_preference: "unrestricted",
          inclusion_text: "",
          exclusion_text: "",
          purpose: "general_survey",
          notes: ""
        }
      }
    });
    const state = formStateFromPlan(plan);
    expect(state.topic).toBe("纤维素基摩擦纳米发电机");
    expect(state.dateMode).toBe("custom");
    expect(state.dateStart).toBe("2022");
    expect(state.languages).toEqual(["en"]);
    expect(state.providers).toEqual(["OpenAlex"]);
  });
});
