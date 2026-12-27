import { containsTerm, normalize, words } from "./text";

/** Skills and tools as `name|alias|alias`. Everything here is matched as whole terms. */
const LEXICON = `
javascript|js;typescript|ts;python;java;kotlin;swift;golang;rust;ruby;php;scala;c++|cpp;c#;.net|dotnet;sql;bash|shell scripting;html|html5;css|css3
react|react.js|reactjs;next.js|nextjs;vue|vue.js|vuejs;angular;svelte;node.js|nodejs|node;express|express.js;django;flask;fastapi;spring boot|spring;ruby on rails|rails;laravel;react native;flutter;graphql;rest api|restful|rest apis;microservices;websockets;tailwind|tailwind css
aws|amazon web services;azure;gcp|google cloud;docker;kubernetes|k8s;terraform;ansible;jenkins;ci/cd|cicd|continuous integration;github actions;gitlab;git;linux;serverless;observability;monitoring
postgresql|postgres;mysql;mongodb;redis;elasticsearch;kafka;snowflake;bigquery;dbt;airflow;spark|apache spark;etl;data warehouse|data warehousing;data modeling|data modelling
machine learning|ml;deep learning;nlp|natural language processing;computer vision;pytorch;tensorflow;scikit-learn|sklearn;pandas;numpy;llm|large language models;statistics;a/b testing|ab testing;data analysis|data analytics;data visualization|data visualisation;tableau;power bi|powerbi;looker;excel;google analytics
unit testing|unit tests;test automation|automated testing;cypress;playwright;selenium;jest;accessibility|a11y|wcag;performance optimization|performance optimisation;system design;security;design systems|design system
figma;sketch;photoshop|adobe photoshop;illustrator|adobe illustrator;user research;usability testing;wireframing|wireframes;prototyping|prototypes;ux|user experience;ui|user interface;interaction design
agile;scrum;kanban;jira;confluence;product management;product strategy;roadmap|roadmapping;stakeholder management|stakeholder engagement;project management|gestion de projet;pmp;prince2;change management;risk management;budgeting|budget management;process improvement;lean;six sigma
seo;sem;content marketing;copywriting;email marketing;social media;paid media;brand management;market research;crm;salesforce;hubspot;lead generation;account management;business development;negotiation;cold calling;customer success;customer service|customer support;sales
accounting|comptabilité;bookkeeping;financial modeling|financial modelling;financial reporting;forecasting;auditing|audit;gaap;ifrs;tax;payroll;quickbooks;sap;oracle;erp;procurement;supply chain;logistics;inventory management
recruiting|recruitment|talent acquisition;onboarding;employee relations;performance management;hris;training;coaching;mentoring;leadership;communication;collaboration;problem solving|problem-solving;teamwork;time management;presentation skills|presentations
patient care;nursing;clinical research;hipaa;electronic health records|ehr|emr;medication administration;triage;cpr;curriculum development;lesson planning;classroom management;teaching
gdpr|rgpd;compliance;contract management|contract negotiation;legal research;iso 27001;soc 2;autocad;solidworks;cad;quality assurance|qa;quality control
`
  .split(/[;\n]/)
  .map((entry) => entry.trim())
  .filter(Boolean)
  .map((entry) => entry.split("|"));

const STOP = new Set(
  `about above across after again against also although among another anyone around because become been before being below best between beyond both bring build building business candidate candidates company could daily days deliver develop during each employer ensure environment equal every everyone excellent experience experienced from full further good great have having help high highly hiring hours ideal ideally include includes including into itself join know knowledge level like location looking made make many member members more most must need needs never nice office only opportunity other others over part people please plus position preferred previous proven provide qualifications related remote required requirement requirements responsibilities responsibility responsible role salary same several should similar skills some someone status strong such successful support take team teams than that their them then there these they thing things this those through time together towards under understanding until upon using various very want well what when where whether which while will with within without work working world would year years your yourself apply application applicants benefits offer offers other least either across degree field
avec avoir cette dans des doit elle entre est être les leur mais mission missions nous notre nos par pas plus poste pour profil recherche recherchons rejoindre sein ses son sont sur une vos votre vous expérience entreprise équipe équipes ans année années compétences`.split(
    /\s+/,
  ),
);
const NOT_KEYWORDS = new Set(
  "US USA UK EU UAE HR CV PTO EOE LLC INC LTD CEO CTO CFO VP FAQ ASAP AM PM EST PST CET GMT OK ID TBD WE YOU OUR THE AND FOR ARE NOT ALL CDI CDD".split(
    " ",
  ),
);
const MAX_KEYWORDS = 30;

export type Keyword = { label: string; aliases: string[] };

/** Pure function of the posting: the same text always yields the same keywords. */
export function extractKeywords(posting: string): Keyword[] {
  const found = new Map<string, Keyword>();
  const known = (term: string) =>
    [...found.values()].some((k) => k.aliases.some((alias) => containsTerm(alias, term)));
  for (const aliases of LEXICON) {
    if (aliases.some((alias) => containsTerm(posting, alias)))
      found.set(aliases[0], { label: aliases[0], aliases });
  }
  // Acronyms and product-like names the lexicon does not know, outside ALL-CAPS headings.
  const prose = posting
    .split("\n")
    .filter((row) => row !== row.toUpperCase())
    .join("\n");
  for (const [token] of prose.matchAll(
    /(?<![\p{L}\p{N}.@/])(?:[A-Z][A-Z0-9]{1,5}|[A-Za-z]+\.(?:js|io)|[A-Z][a-z]+[A-Z]\w+)(?![\p{L}\p{N}])/gu,
  )) {
    const key = normalize(token);
    if (!NOT_KEYWORDS.has(token) && !found.has(key) && !known(key))
      found.set(key, { label: token, aliases: [key] });
  }
  const counts = new Map<string, number>();
  for (const word of words(posting))
    if (word.length >= 5 && !STOP.has(word) && !/\d/.test(word))
      counts.set(word, (counts.get(word) ?? 0) + 1);
  const repeated = [...counts]
    .filter(([word, count]) => count >= 2 && !known(word))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [word] of repeated) {
    if (found.size >= MAX_KEYWORDS) break;
    if (!known(word)) found.set(word, { label: word, aliases: [word] });
  }
  return [...found.values()].slice(0, MAX_KEYWORDS);
}

export function matchKeywords(resume: string, posting: string) {
  const keywords = extractKeywords(posting);
  const has = (keyword: Keyword) => keyword.aliases.some((alias) => containsTerm(resume, alias));
  const matched = keywords.filter(has).map((keyword) => keyword.label);
  const missing = keywords.filter((keyword) => !has(keyword)).map((keyword) => keyword.label);
  return {
    matched,
    missing,
    /** Null when the posting has no recognisable keywords, so no score is made up. */
    coverage: keywords.length ? Math.round((matched.length / keywords.length) * 100) : null,
  };
}

export type StructureCheck = { label: string; passed: boolean; advice: string };

/** Employment dates such as "2019 - 2023" or "01/2019 - 12/2023" look like phone numbers. */
function hasPhone(resume: string): boolean {
  const withoutDates = resume.replace(
    /\b(?:\d{1,2}[/.-]){0,2}(?:19|20)\d{2}\b(?:-\d{2}\b){0,2}/g,
    "|",
  );
  return /(?:\+|\(|\b)\d[\d \t().-]{6,}\d/.test(withoutDates);
}

/** Only what plain text can really show. Fonts, columns and graphics are not visible here. */
export function checkStructure(resume: string): StructureCheck[] {
  const count = words(resume).length;
  const rows = resume.split("\n").map((row) => row.trim());
  const heading = (pattern: RegExp) =>
    rows.some((row) => row.length <= 45 && pattern.test(normalize(row)));
  const longest = Math.max(0, ...rows.map((row) => words(row).length));
  const garbled = (resume.match(/[\uFFFD\uE000-\uF8FF]|\(cid:\d+\)/g) ?? []).length;
  return [
    {
      label: "Contact email",
      passed: /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(resume),
      advice: "Add an email address in plain text.",
    },
    {
      label: "Phone number",
      passed: hasPhone(resume),
      advice: "Add a phone number, or ignore this if the application form asks for it.",
    },
    {
      label: "Experience section",
      passed: heading(/\b(experience|employment|work history|expérience\w*|parcours)\b/u),
      advice: "Put your roles under a plain “Experience” heading.",
    },
    {
      label: "Education section",
      passed: heading(/\b(education|qualifications|training|formation|études)\b/u),
      advice: "Put your studies under a plain “Education” heading.",
    },
    {
      label: "Skills section",
      passed: heading(/\b(skills|technologies|competenc\w+|compétences|expertise)\b/u),
      advice: "List your skills under a plain “Skills” heading.",
    },
    {
      label: "Dates",
      passed: /\b(?:19|20)\d{2}\b/.test(resume),
      advice: "Give years for your roles and studies.",
    },
    {
      label: "Length",
      passed: count >= 150 && count <= 1200,
      advice: count < 150 ? "Add more detail: under 150 words." : "Shorten it: over 1,200 words.",
    },
    {
      label: "Scannable lines",
      passed: longest <= 60,
      advice: "Break long paragraphs into shorter bullet points.",
    },
    {
      label: "Readable characters",
      passed: garbled === 0,
      advice: "Some characters did not convert to text. Export the file again or retype them.",
    },
  ];
}

export const WEIGHTS = { keywordMatch: 0.5, experienceRelevance: 0.3, structure: 0.2 };

export function overallScore(parts: {
  keywordMatch: number | null;
  experienceRelevance: number;
  structure: number;
}): number {
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) {
    const value = parts[key];
    if (value === null) continue;
    total += value * WEIGHTS[key];
    weight += WEIGHTS[key];
  }
  return Math.round(total / weight);
}

/** Share of the posting's requirements that are met, counting partial ones as half. */
export function requirementAlignment(met: number, partial: number, missing: number): number {
  return Math.round(((met + partial / 2) / (met + partial + missing)) * 100);
}
