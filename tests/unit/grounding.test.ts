import { describe, expect, it } from "vitest";
import {
  groundCoverLetter,
  groundPortfolio,
  groundResume,
  isClaimGrounded,
  isNameGrounded,
  source,
} from "@/lib/ai/grounding";
import { containsTerm, numbers, quantities } from "@/lib/ai/text";
import { engineer, french, nurse } from "../fixtures/ai-quality";

const honest = {
  summary: "Frontend engineer who built customer dashboards. Reduced page load time by 35%.",
  experience: [
    {
      role: "Frontend Engineer",
      company: "Acme GmbH",
      period: "2021 – 2024",
      bullets: ["Built customer dashboards in React", "Mentored 2 junior developers"],
    },
  ],
  education: [{ degree: "BSc Computer Science", school: "TU Munich", period: "2018" }],
  skills: { technical: ["React", "TypeScript", "Node.js"], soft: [] },
  projects: [],
};

describe("resume grounding", () => {
  it("leaves an honest resume untouched", () => {
    expect(groundResume(honest, source(engineer.resume))).toEqual({ content: honest, notices: [] });
  });

  it("removes invented employers, schools, skills, numbers and qualifications, and says so", () => {
    const { content, notices } = groundResume(
      {
        summary: "Frontend engineer. Led a team of 40 people. Holds an MBA. Award-winning speaker.",
        experience: [
          ...honest.experience,
          {
            role: "Principal Architect",
            company: "Google",
            period: "2015 – 2018",
            bullets: ["Ran Search"],
          },
          {
            role: "Web Developer",
            company: "Northwind",
            period: "2016 – 2021",
            bullets: ["Maintained the online shop", "Grew revenue by 250%"],
          },
        ],
        education: [{ degree: "PhD Physics", school: "MIT", period: "2012" }],
        skills: { technical: ["React", "Kubernetes"], soft: ["Leadership"] },
        projects: [{ name: "Moonshot", description: "x", tech: [] }],
      },
      source(engineer.resume),
    );
    expect(content.summary).toBe("Frontend engineer.");
    expect(content.experience.map((item) => item.company)).toEqual(["Acme GmbH", "Northwind"]);
    expect(content.experience[1]).toMatchObject({
      period: "",
      bullets: ["Maintained the online shop"],
    });
    expect(content.education).toEqual([]);
    expect(content.skills).toEqual({ technical: ["React"], soft: [] });
    expect(content.projects).toEqual([]);
    expect(notices[0]).toMatch(/could not find it in what you supplied/);
  });

  it("works with accents and other languages", () => {
    const from = source(french.resume);
    expect(isNameGrounded("Société Lumière", from)).toBe(true);
    expect(isNameGrounded("Université de Paris", from)).toBe(false);
    expect(isClaimGrounded("Coordination de 4 prestataires.", from)).toBe(true);
  });

  it("accepts equivalent wording for qualifications that are present", () => {
    expect(isClaimGrounded("Holds a bachelor's degree.", source(engineer.resume))).toBe(true);
    expect(isClaimGrounded("Holds a master's degree.", source(engineer.resume))).toBe(false);
    expect(isClaimGrounded("CPR certified nurse.", source(nurse.resume))).toBe(true);
  });
});

describe("cover letter grounding", () => {
  const letter = (body: string) =>
    groundCoverLetter(
      {
        greeting: "Dear Globex,",
        opening: "I am applying.",
        body: [body],
        closing: "Thank you.",
        highlights: [],
      },
      source(engineer.resume),
      source(engineer.posting),
    );

  it("does not let requirements of the posting become claims about the candidate", () => {
    const { paragraphs, notices } = letter(
      "I bring 5 years of experience with GraphQL. I hold a Master's degree. I built dashboards in React.",
    );
    expect(paragraphs[1]).toBe("I built dashboards in React.");
    expect(notices).toHaveLength(1);
  });

  it("may still quote the posting itself", () => {
    expect(letter("Your posting asks for 5 years of experience.").notices).toEqual([]);
  });
});

describe("portfolio grounding", () => {
  it("removes an invented outcome but keeps the project", () => {
    const { content } = groundPortfolio(
      {
        headline: "Frontend Engineer",
        about: "Builds dashboards.",
        skills: ["React"],
        projects: [
          {
            name: "Dashboards",
            tagline: "",
            description: "Built in React.",
            tech: ["React"],
            impact: "Saved $2M",
          },
        ],
        experience: [],
      },
      source(engineer.resume),
    );
    expect(content.projects[0]).toMatchObject({ name: "Dashboards", impact: "" });
  });
});

describe("text matching", () => {
  it("matches whole terms only", () => {
    expect(containsTerm("I use C++ and C#", "C++")).toBe(true);
    expect(containsTerm("JavaScript developer", "Java")).toBe(false);
    expect(containsTerm("Built REST APIs.", "rest api")).toBe(true);
    expect(containsTerm("node.js", "Node.js")).toBe(true);
  });
  it("tells amounts, money and percentages apart", () => {
    expect(quantities("$2M, 2 million euros, 35 percent, 3 people")).toEqual([
      { value: "2000000", unit: "$" },
      { value: "2000000", unit: "$" },
      { value: "35", unit: "%" },
      { value: "3", unit: "" },
    ]);
    const from = source("Managed 2 developers and a budget of €1.5 million. Cut costs by 10%.");
    for (const claim of ["Saved $2M.", "Grew 2%.", "Managed 10M users."])
      expect(isClaimGrounded(claim, from)).toBe(false);
    for (const claim of ["Managed a €1.5M budget.", "Cut costs by 10 percent.", "Led 2 people."])
      expect(isClaimGrounded(claim, from)).toBe(true);
  });
  it("compares numbers by value", () => {
    expect(numbers("1,200 users, 35% and 2.5x")).toEqual(["1200", "35", "2.5"]);
  });
});
