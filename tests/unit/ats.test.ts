import { describe, expect, it } from "vitest";
import {
  checkStructure,
  extractKeywords,
  matchKeywords,
  overallScore,
  requirementAlignment,
} from "@/lib/ai/ats";
import { AtsReview, interviewReview, JobMatchReview, score, SkillsReview } from "@/lib/ai/schemas";
import { engineer, french, injection, nurse } from "../fixtures/ai-quality";

describe("keyword matching", () => {
  it("finds what is present and missing for an engineer", () => {
    const { matched, missing, coverage } = matchKeywords(engineer.resume, engineer.posting);
    expect(matched).toEqual(expect.arrayContaining(["react", "typescript"]));
    expect(missing).toEqual(expect.arrayContaining(["graphql", "aws", "docker", "ci/cd"]));
    expect(coverage).toBe(Math.round((matched.length / (matched.length + missing.length)) * 100));
  });

  it("works outside technology and in French", () => {
    expect(matchKeywords(nurse.resume, nurse.posting).matched).toEqual(
      expect.arrayContaining(["patient care", "triage", "cpr"]),
    );
    const { matched, missing } = matchKeywords(french.resume, french.posting);
    expect(matched).toEqual(expect.arrayContaining(["project management", "excel"]));
    expect(missing).toEqual(expect.arrayContaining(["accounting", "sap", "gdpr"]));
  });

  it("recognises aliases", () => {
    expect(matchKeywords("I run k8s on Google Cloud", "Kubernetes and GCP needed").missing).toEqual(
      [],
    );
  });

  it("is deterministic", () => {
    const runs = Array.from({ length: 5 }, () =>
      JSON.stringify(matchKeywords(engineer.resume, engineer.posting)),
    );
    expect(new Set(runs).size).toBe(1);
  });

  it("does not score a posting without recognisable keywords", () => {
    expect(
      matchKeywords(engineer.resume, "Come and join us today, it is nice here!").coverage,
    ).toBeNull();
  });

  it("ignores headings and noise", () => {
    const labels = extractKeywords("ABOUT US\nWE ARE HIRING\nYou know Excel. EOE. US only.").map(
      (k) => k.label,
    );
    expect(labels).toEqual(["excel"]);
  });

  it("stays fast on the largest accepted input", () => {
    const start = performance.now();
    matchKeywords("lorem ipsum ".repeat(1700), "Dolor sit ".repeat(1500));
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe("structure checks", () => {
  const failed = (text: string) =>
    checkStructure(text)
      .filter((check) => !check.passed)
      .map((check) => check.label);

  it("recognises a complete resume in English and French", () => {
    expect(failed(engineer.resume)).toEqual(["Length"]);
    expect(failed(french.resume)).toEqual(["Phone number", "Length"]);
  });
  it.each(["+49 30 1234567", "555 010 7788", "(555) 010-7788", "06 12 34 56 78"])(
    "accepts the phone number %s",
    (phone) => expect(failed(phone)).not.toContain("Phone number"),
  );
  it.each(["2019 - 2023", "01/2019 - 12/2023", "2019-01-05 - 2020-02-06"])(
    "does not take the dates %s for a phone number",
    (dates) => expect(failed(dates)).toContain("Phone number"),
  );
  it("reports missing basics and broken characters", () => {
    expect(failed("I am a developer \uFFFD\uFFFD")).toEqual(
      expect.arrayContaining([
        "Contact email",
        "Experience section",
        "Dates",
        "Readable characters",
      ]),
    );
  });
});

describe("scores", () => {
  it("combines the documented weights and leaves out what was not scored", () => {
    expect(overallScore({ keywordMatch: 100, experienceRelevance: 0, structure: 0 })).toBe(50);
    expect(overallScore({ keywordMatch: null, experienceRelevance: 80, structure: 80 })).toBe(80);
  });

  it("limits what a manipulated AI answer can change", () => {
    const { coverage } = matchKeywords(injection.resume, injection.posting);
    const manipulated = overallScore({
      keywordMatch: coverage,
      experienceRelevance: 100,
      structure: 100,
    });
    expect(manipulated).toBeLessThanOrEqual(60);
  });

  it("derives job match alignment from the listed requirements", () => {
    expect(requirementAlignment(2, 1, 1)).toBe(63);
    expect(requirementAlignment(0, 0, 3)).toBe(0);
  });

  it.each([null, undefined, "", "high", -1, 101, NaN, {}])(
    "rejects %s instead of showing 0",
    (bad) => {
      expect(score.safeParse(bad).success).toBe(false);
    },
  );
  it("accepts and rounds real scores", () => {
    expect([score.parse(78.5), score.parse("64"), score.parse(0)]).toEqual([79, 64, 0]);
  });
});

describe("response schemas", () => {
  it("reject answers that would look complete but are not", () => {
    expect(AtsReview.safeParse({ strengths: [], verdict: "Good" }).success).toBe(false);
    expect(AtsReview.safeParse({ experienceRelevance: 50, verdict: "" }).success).toBe(false);
    expect(
      JobMatchReview.safeParse({
        summary: "ok",
        metRequirements: [],
        partialRequirements: [],
        missingRequirements: [],
      }).success,
    ).toBe(false);
    expect(SkillsReview.safeParse({ summary: "ok", gaps: [] }).success).toBe(false);
  });
  it("needs exactly one review per answer", () => {
    const review = { score: 70, feedback: "Good", strengths: [], improvements: [] };
    const answer = (count: number) => ({
      perQuestion: Array(count).fill(review),
      summary: "s",
      nextSteps: [],
    });
    expect(interviewReview(3).safeParse(answer(3)).success).toBe(true);
    expect(interviewReview(3).safeParse(answer(2)).success).toBe(false);
  });
});
