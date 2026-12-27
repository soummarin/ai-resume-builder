/**
 * Stand-in for the AI gateway. It answers from the text it receives, so the app's own prompt,
 * validation, grounding and storage run for real. It says nothing about real model quality:
 * that is what `npm run eval:ai` is for.
 *
 * A test asks for a failure by putting a marker such as [[ai:malformed]] in its input.
 */
type Reply = { status: number; content: string };

export function answer(body: { messages: { content: unknown }[] }): Reply {
  const prompt = body.messages
    .map(({ content }) => (typeof content === "string" ? content : JSON.stringify(content)))
    .join("\n");
  const ok = (value: unknown): Reply => ({
    status: 200,
    content: typeof value === "string" ? value : JSON.stringify(value),
  });
  const mode = prompt.match(/\[\[ai:(\w+)\]\]/)?.[1];
  if (mode === "malformed") return ok('{"summary": "cut off');
  if (mode === "down") return { status: 500, content: "" };
  if (mode === "credits") return { status: 402, content: "" };
  const invent = mode === "invent";
  const block = (name: string) =>
    prompt.match(new RegExp(`<data name="${name}">\\n([\\s\\S]*?)\\n</data>`))?.[1] ?? "";
  const has = (key: string) => prompt.includes(`"${key}"`);

  if (prompt.includes("Transcribe the text"))
    return ok("Maya Chen\nFrontend Engineer, Acme GmbH, 2021 - 2024\nSkills: React, TypeScript");
  if (has("perQuestion")) {
    const count = prompt.match(/^Question \d+:/gm)?.length ?? 0;
    return ok({
      perQuestion: Array.from({ length: count }, (_, index) => ({
        score: 70 + index + 0.5,
        feedback: `Clear answer number ${index + 1}.`,
        strengths: ["Concrete"],
        improvements: ["Add the result"],
      })),
      summary: "A solid practice session.",
      nextSteps: ["Practise shorter answers"],
    });
  }
  if (has("experienceRelevance"))
    return ok({
      experienceRelevance: 72.4,
      strengths: ["React experience is described"],
      weaknesses: ["GraphQL is not mentioned"],
      recommendations: ["Add a phone number"],
      verdict: "A reasonable match with some gaps.",
    });
  if (has("greeting"))
    return ok({
      greeting: "Dear hiring team,",
      opening: "I am applying for this role.",
      body: [
        `I built customer dashboards in React.${invent ? " I hold a PhD and increased sales by 400%." : ""}`,
      ],
      closing: "Thank you for your time.",
      highlights: ["Customer dashboards in React"],
    });
  if (has("metRequirements"))
    return ok({
      summary: "Most requirements are covered.",
      metRequirements: ["React"],
      partialRequirements: ["Testing"],
      missingRequirements: ["GraphQL"],
      suggestions: ["Learn GraphQL basics"],
    });
  if (has("strongSkills"))
    return ok({
      summary: "Strong in frontend work.",
      strongSkills: ["React"],
      developingSkills: ["Testing"],
      gaps: [{ skill: "GraphQL", why: "Often required", nextStep: "Build a small API" }],
    });
  if (has("actions"))
    return ok({
      summary: "Follow up first.",
      actions: [
        { application: 1, title: "Send a follow-up", why: "A week has passed", urgency: "high" },
        { application: 99, title: "Ghost action", why: "Does not exist", urgency: "low" },
      ],
    });
  if (has("questions"))
    return ok({
      questions: ["Tell me about a project.", "How do you test?", "Describe a conflict."].map(
        (q) => ({ q, type: "behavioral", tip: "Use a real example." }),
      ),
    });
  if (has("tagline"))
    return ok({
      headline: "Frontend Engineer",
      about: "Builds customer dashboards.",
      skills: ["React", ...(invent ? ["Kubernetes"] : [])],
      projects: [
        {
          name: "Dashboards",
          tagline: "",
          description: "Customer dashboards.",
          tech: [],
          impact: "",
        },
      ],
      experience: [],
    });
  if (has("technical")) {
    const employer = block("experience").match(/Acme GmbH/)?.[0];
    return ok({
      summary: "Frontend engineer who built customer dashboards.",
      experience: [
        ...(employer
          ? [
              {
                role: "Frontend Engineer",
                company: employer,
                period: "2021 - 2024",
                bullets: ["Built customer dashboards in React"],
              },
            ]
          : []),
        ...(invent
          ? [
              {
                role: "Principal Architect",
                company: "Google",
                period: "2010 - 2015",
                bullets: ["Ran Search"],
              },
            ]
          : []),
      ],
      education: [],
      skills: { technical: ["React"], soft: [] },
      projects: [],
    });
  }
  return { status: 400, content: "" };
}
