import { queryOptions } from "@tanstack/react-query";
import { getMe } from "@/features/account/account.functions";
import { listApplications } from "@/features/applications/applications.functions";
import { getDocument, listDocuments } from "@/features/documents/documents.functions";
import { getInterview, listInterviews } from "@/features/interview/interview.functions";
import { listMyPortfolios } from "@/features/portfolio/portfolio.functions";
import { listAnalyses } from "@/features/analyses/analyses.functions";

export type DocumentKind = "resume" | "cover_letter";

export const analysesOptions = queryOptions({
  queryKey: ["analyses"],
  queryFn: () => listAnalyses(),
});
export const profileOptions = queryOptions({ queryKey: ["me"], queryFn: () => getMe() });
export const applicationsOptions = queryOptions({
  queryKey: ["apps"],
  queryFn: () => listApplications(),
});
export const documentsOptions = (kind: DocumentKind) =>
  queryOptions({
    queryKey: ["documents", kind],
    queryFn: () => listDocuments({ data: { kind } }),
  });
export const documentOptions = (id: string) =>
  queryOptions({
    queryKey: ["document", id],
    queryFn: () => getDocument({ data: { id } }),
    retry: false,
  });
export const interviewsOptions = queryOptions({
  queryKey: ["interviews"],
  queryFn: () => listInterviews(),
});
export const interviewOptions = (id: string) =>
  queryOptions({
    queryKey: ["interview", id],
    queryFn: () => getInterview({ data: { id } }),
    retry: false,
  });
export const portfoliosOptions = queryOptions({
  queryKey: ["my-portfolios"],
  queryFn: () => listMyPortfolios(),
});
