import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/layout/LegalPage";
import { pageHead } from "@/lib/http/page-head";

export const Route = createFileRoute("/terms")({
  head: () =>
    pageHead("Terms of use (draft)", "The terms for using CareerForge AI.", { noindex: true }),
  component: () => (
    <LegalPage
      title="Terms of use"
      sections={[
        [
          "The service",
          <p key="a">
            CareerForge AI helps you write application documents, compare them with job
            descriptions, practise interviews and track applications. It is operated by [legal name]
            and is currently free. You must be at least [age] to use it.
          </p>,
        ],
        [
          "AI results are drafts",
          <p key="a">
            Text and scores are produced with the help of AI and can be wrong or incomplete. Check
            everything before you send it. A score is an estimate; it does not predict whether an
            employer or an applicant tracking system will accept you.
          </p>,
        ],
        [
          "Your content",
          <p key="a">
            You keep all rights to what you enter and create. You allow us to store and process it
            only to provide the service. Submit only information you are allowed to share, and make
            sure your documents are truthful.
          </p>,
        ],
        [
          "Fair use",
          <p key="a">
            AI requests are limited per account. Do not try to bypass limits, access other people's
            data, disrupt the service, or publish unlawful or misleading portfolio pages. We may
            suspend accounts that do.
          </p>,
        ],
        [
          "Ending your use",
          <p key="a">
            You can delete your account in Settings at any time. We may change or end the service
            with [notice period] notice.
          </p>,
        ],
        [
          "Liability and governing law",
          <p key="a">[To be completed by the owner's legal adviser.]</p>,
        ],
      ]}
    />
  ),
});
