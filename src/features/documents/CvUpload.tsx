import { useId, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Upload } from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";
import { trackUpload } from "@/features/analytics/analytics";
import { ACCEPTED_FILES, readCvFile } from "./files";
import { readScannedResume } from "@/features/account/onboarding.functions";

type Props = {
  onText: (text: string) => void;
  /** Longer files are cut to what the field accepts, and the user is told. */
  maxLength: number;
  label?: string;
  className?: string;
};

export function CvUpload({
  onText,
  maxLength,
  label = "Upload PDF, DOCX or TXT",
  className,
}: Props) {
  const id = useId();
  const { user } = useAuth();
  const scan = useServerFn(readScannedResume);
  const [note, setNote] = useState<string | null>(null);
  const read = useMutation({
    mutationFn: (file: File) => readCvFile(file, user ? (data) => scan({ data }) : null),
    onMutate: () => setNote(null),
    onSuccess: ({ text, method }, file) => {
      onText(text.slice(0, maxLength));
      setNote(
        text.length > maxLength
          ? `${file.name} was longer than this field allows, so the end was cut off.`
          : method === "scan"
            ? `${file.name} was read from an image. Please check it for mistakes.`
            : `${file.name} added.`,
      );
      if (user) trackUpload(method);
    },
  });
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-primary hover:underline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
      >
        {read.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Upload className="h-3.5 w-3.5" />
        )}
        {read.isPending ? "Reading file…" : label}
        <input
          id={id}
          type="file"
          accept={ACCEPTED_FILES}
          disabled={read.isPending}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) read.mutate(file);
          }}
        />
      </label>
      {read.error ? (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {read.error.message}
        </p>
      ) : (
        note && (
          <p role="status" className="mt-1 text-xs text-muted-foreground">
            {note}
          </p>
        )
      )}
    </div>
  );
}
