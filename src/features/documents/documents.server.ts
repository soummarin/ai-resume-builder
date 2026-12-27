import { matchKeywords } from "@/lib/ai/ats";
import { AIError, data as block, generateStructured } from "@/lib/ai/client.server";
import { groundCoverLetter, groundResume, source } from "@/lib/ai/grounding";
import { CoverLetterDraft, ResumeContent, type CoverLetterContent } from "@/lib/ai/schemas";
import type { CoverLetterInput, ResumeInput } from "./documents.functions";

/** Writes and fact-checks a resume. Shared by the app and the live AI evaluation. */
export async function writeResume(data: ResumeInput) {
  const facts = [data.experience, data.education, data.skills, data.projects];
  const draft = await generateStructured({
    schema: ResumeContent,
    role: "You are an expert resume writer. You turn a candidate's own notes into a clear, concise resume.",
    prompt: `Structure these notes into a resume${data.targetRole ? " aimed at the target role" : ""}.
${block("current title", data.title)}
${block("target role", data.targetRole)}
${block("experience", data.experience)}
${block("education", data.education)}
${block("skills", data.skills)}
${block("projects", data.projects)}
${block("certifications", data.certifications)}

Start bullets with a strong verb. Use a number only if it is written in the notes, and do not calculate years of experience. List a skill only if it is named in the notes. The target role is an aim, not a job the candidate has held.
Return JSON: {"summary":"2-3 sentences","experience":[{"role":"","company":"","period":"","bullets":[""]}],"education":[{"degree":"","school":"","period":""}],"skills":{"technical":[],"soft":[]},"projects":[{"name":"","description":"","tech":[]}]}`,
  });
  const { content, notices } = groundResume(
    draft,
    source(data.title, ...facts, data.certifications),
  );
  if (!content.experience.length && !content.education.length && !content.projects.length) {
    const hasSkills = content.skills.technical.length + content.skills.soft.length > 0;
    if (!content.summary && !hasSkills)
      throw new AIError("invalid", "nothing left after grounding", false);
  }
  return { content, notices };
}

/** Writes a letter whose statements about the candidate all come from the resume. */
export async function writeCoverLetter(data: CoverLetterInput) {
  const draft = await generateStructured({
    schema: CoverLetterDraft,
    role: "You are an expert career writer. You write specific, honest cover letters without clichés.",
    prompt: `Write a cover letter of 250-400 words in a ${data.tone} tone.
${block("candidate name", data.fullName)}
${block("role", data.targetRole)}
${block("company", data.company)}
${block("hiring manager", data.hiringManager || "Hiring Manager")}
${block("resume", data.resume)}
${block("job description", data.jobDescription)}

Everything said about the candidate must come from the resume. Never claim a requirement from the job description that the resume does not show. Do not add a sign-off or a signature.
Return JSON: {"greeting":"","opening":"","body":["paragraph"],"closing":"","highlights":["resume fact used"]}`,
  });
  const letter = groundCoverLetter(draft, source(data.resume), source(data.jobDescription));
  if (letter.paragraphs.length < 2) throw new AIError("invalid", "letter mostly ungrounded", false);
  const content: CoverLetterContent = {
    text: [draft.greeting, ...letter.paragraphs, `Sincerely,\n${data.fullName}`].join("\n\n"),
    highlights: letter.highlights,
    keywordCoverage: matchKeywords(data.resume, data.jobDescription).coverage,
  };
  return { content, notices: letter.notices };
}
