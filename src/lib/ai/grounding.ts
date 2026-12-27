import { containsTerm, normalize, quantities, words } from "./text";
import type { CoverLetterDraft, PortfolioContent, ResumeContent } from "./schemas";

/**
 * Checks generated text against the user's own input. The prompt already forbids invention;
 * this is the part that does not depend on the model obeying it.
 */
const FILLER = new Set(
  "the and for with from at of in on to a an de la le les du des et en".split(" "),
);

export type Source = { text: string; words: Set<string>; quantities: Set<string> };

export function source(...parts: string[]): Source {
  const text = parts.filter(Boolean).join("\n");
  return {
    text,
    words: new Set(words(text)),
    quantities: new Set(quantities(text).flatMap(({ value, unit }) => [value, value + unit])),
  };
}

/** A name, title or skill is grounded when all of its meaningful words were supplied. */
export function isNameGrounded(value: string, from: Source): boolean {
  if (containsTerm(from.text, value)) return true;
  const parts = words(value).filter((word) => !FILLER.has(word));
  return parts.length > 0 && parts.every((word) => from.words.has(word));
}

const QUALIFICATIONS: [claim: RegExp, evidence: RegExp][] = [
  [/\b(ph\.?d|doctorate|doctoral)\b/, /\b(ph\.?\s?d|doctor\w*|dphil)\b/],
  [/\bmba\b/, /\bmba\b/],
  [/\bmaster'?s\b/, /\b(master\w*|m\.?\s?(sc|a|s|eng|ba|phil))\b/],
  [/\bbachelor'?s\b/, /\b(bachelor\w*|licence|b\.?\s?(sc|a|s|eng|tech|com))\b/],
  [/\b(certified|certifications?|certificate)\b/, /\bcertifi\w*/],
  [/\b(licensed|chartered|accredited)\b/, /\b(licen[sc]\w*|charter\w*|accredit\w*)\b/],
  [/\baward(s|ed|-winning)?\b/, /\b(award\w*|prize|winner|honou?rs?|prix)\b/],
];

export function isClaimGrounded(sentence: string, from: Source): boolean {
  if (quantities(sentence).some(({ value, unit }) => !from.quantities.has(value + unit)))
    return false;
  const claim = normalize(sentence);
  const evidence = normalize(from.text);
  return QUALIFICATIONS.every(([said, proof]) => !said.test(claim) || proof.test(evidence));
}

/** Collects what was removed, so the user is told instead of silently losing text. */
export class Audit {
  readonly removed: string[] = [];

  sentences(text: string, from: Source): string {
    return text
      .split(/(?<=[.!?])\s+(?=\S)/)
      .filter((sentence) => isClaimGrounded(sentence, from) || this.drop(sentence))
      .join(" ")
      .trim();
  }
  names(list: string[], from: Source): string[] {
    const kept = list.filter((name) => isNameGrounded(name, from) || this.drop(name));
    return [...new Set(kept)];
  }
  name(value: string, from: Source): string {
    return !value || isNameGrounded(value, from) || this.drop(value) ? value : "";
  }
  claim(value: string, from: Source): string {
    return !value || isClaimGrounded(value, from) || this.drop(value) ? value : "";
  }
  notices(): string[] {
    if (!this.removed.length) return [];
    const shown = this.removed.slice(0, 5).map((text) => `“${text.slice(0, 120)}”`);
    const more = this.removed.length - shown.length;
    return [
      `Removed because we could not find it in what you supplied: ${shown.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
    ];
  }
  private drop(text: string): false {
    this.removed.push(text.trim());
    return false;
  }
}

export function groundResume(draft: ResumeContent, from: Source) {
  const audit = new Audit();
  const content: ResumeContent = {
    summary: audit.sentences(draft.summary, from),
    experience: draft.experience
      .map((item) => ({
        role: audit.name(item.role, from),
        company: audit.name(item.company, from),
        period: audit.claim(item.period, from),
        bullets: item.bullets.filter((bullet) => audit.claim(bullet, from)),
      }))
      .filter((item) => item.role || item.company),
    education: draft.education
      .map((item) => ({
        degree: audit.name(item.degree, from),
        school: audit.name(item.school, from),
        period: audit.claim(item.period, from),
      }))
      .filter((item) => item.degree || item.school),
    skills: {
      technical: audit.names(draft.skills.technical, from),
      soft: audit.names(draft.skills.soft, from),
    },
    projects: draft.projects
      .map((item) => ({
        name: audit.name(item.name, from),
        description: audit.sentences(item.description, from),
        tech: audit.names(item.tech, from),
      }))
      .filter((item) => item.name),
  };
  return { content, notices: audit.notices() };
}

export function groundPortfolio(draft: PortfolioContent, from: Source) {
  const audit = new Audit();
  const content: PortfolioContent = {
    headline: audit.claim(draft.headline, from),
    about: draft.about
      .split(/\n+/)
      .map((paragraph) => audit.sentences(paragraph, from))
      .filter(Boolean)
      .join("\n\n"),
    skills: audit.names(draft.skills, from),
    projects: draft.projects
      .map((item) => ({
        name: audit.name(item.name, from),
        tagline: audit.claim(item.tagline, from),
        description: audit.sentences(item.description, from),
        tech: audit.names(item.tech, from),
        impact: audit.claim(item.impact, from),
      }))
      .filter((item) => item.name),
    experience: draft.experience
      .map((item) => ({
        role: audit.name(item.role, from),
        company: audit.name(item.company, from),
        period: audit.claim(item.period, from),
        summary: audit.sentences(item.summary, from),
      }))
      .filter((item) => item.role || item.company),
  };
  return { content, notices: audit.notices() };
}

const FIRST_PERSON = /\b(i|i'm|i've|my|me|je|j'ai|mon|ma|mes)\b/;

/** What the letter says about the candidate must come from the resume, not from the posting. */
export function groundCoverLetter(draft: CoverLetterDraft, resume: Source, posting: Source) {
  const audit = new Audit();
  const either = source(resume.text, posting.text);
  const check = (paragraph: string) =>
    paragraph
      .split(/(?<=[.!?])\s+(?=\S)/)
      .map((sentence) =>
        audit.sentences(sentence, FIRST_PERSON.test(normalize(sentence)) ? resume : either),
      )
      .filter(Boolean)
      .join(" ");
  const paragraphs = [draft.opening, ...draft.body, draft.closing].map(check).filter(Boolean);
  return {
    paragraphs,
    highlights: draft.highlights.filter((item) => audit.claim(item, resume)),
    notices: audit.notices(),
  };
}
