import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/layout/LegalPage";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead("Privacy policy (draft)", "How CareerForge AI handles your data.", { noindex: true }),
  component: () => (
    <LegalPage
      title="Privacy policy"
      sections={[
        [
          "Who is responsible",
          <p key="a">
            CareerForge AI is operated by [legal name, address]. For privacy questions, write to
            [contact email]. [Data protection officer or EU/UK representative, if required.]
          </p>,
        ],
        [
          "What we store",
          <ul key="a" className="list-disc space-y-2 pl-5">
            <li>Your account: email address, name, and the sign-in method you use.</li>
            <li>
              What you create: resumes, cover letters, analyses, interview answers and feedback,
              portfolios, tracked applications and your profile.
            </li>
            <li>
              Usage: which tools you use and when, with simple values such as a score. We do not
              record company names, job titles or document text in usage data.
            </li>
          </ul>,
        ],
        [
          "How AI is used",
          <p key="a">
            When you run an AI tool, the text you submit is sent to a language model (currently
            Google Gemini) to produce your result. PDF, Word and text files are read in your
            browser. Scans and photos are sent to the model to be transcribed. Scores are estimates
            to help you edit; no decision about you is made with them. [Confirm the provider's
            retention and training terms.]
          </p>,
        ],
        [
          "Who can see it",
          <p key="a">
            Other users cannot see your data. A portfolio is visible to anyone with its address
            while it is published; the email you enter for the HTML export is never shown on that
            page. We use these providers: Cloudflare (hosting), Supabase (database and sign-in),
            Google (AI model, and sign-in if you choose it), [error monitoring provider, if
            enabled]. [Locations and transfer safeguards.]
          </p>,
        ],
        [
          "Cookies and local storage",
          <p key="a">
            Your browser stores your sign-in session, and unfinished form text until you close the
            tab or sign out. We do not use advertising or third-party tracking cookies.
          </p>,
        ],
        [
          "How long we keep it",
          <p key="a">
            Until you delete it or your account. Deleting your account removes all of the data above
            from the live database immediately. Backups expire after [period].
          </p>,
        ],
        [
          "Your choices",
          <p key="a">
            In Settings you can correct your profile, export your data and delete your account.
            Depending on where you live you may have further rights, including to complain to a data
            protection authority. [Legal bases for processing.]
          </p>,
        ],
      ]}
    />
  ),
});
