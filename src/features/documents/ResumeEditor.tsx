import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { ListField, RepeatedFields, TextAreaField, TextField } from "@/components/shared/fields";
import type { ResumeContent } from "@/lib/ai/schemas";
import type { ResumeDetails } from "./ResumeView";

type Value = { title: string; details: ResumeDetails; content: ResumeContent };

export function ResumeEditor({
  initial,
  pending,
  error,
  onSave,
  onCancel,
}: {
  initial: Value;
  pending: boolean;
  error: Error | null;
  onSave: (value: Value) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [details, setDetails] = useState(initial.details);
  const [content, setContent] = useState(initial.content);
  const detail = (key: keyof ResumeDetails) => (value: string) =>
    setDetails((now) => ({ ...now, [key]: value }));
  const set = <K extends keyof ResumeContent>(key: K, value: ResumeContent[K]) =>
    setContent((now) => ({ ...now, [key]: value }));
  return (
    <form
      aria-label="Edit resume"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ title, details, content });
      }}
    >
      <TextField label="Saved as" value={title} onChange={setTitle} required maxLength={200} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Full name"
          value={details.fullName}
          onChange={detail("fullName")}
          required
          maxLength={120}
        />
        <TextField label="Title" value={details.title} onChange={detail("title")} />
        <TextField label="Email" value={details.email} onChange={detail("email")} />
        <TextField label="Location" value={details.location} onChange={detail("location")} />
      </div>
      <TextAreaField
        label="Summary"
        value={content.summary}
        onChange={(value) => set("summary", value)}
        rows={4}
        maxLength={3000}
      />
      <RepeatedFields
        title="Experience"
        itemName="role"
        items={content.experience}
        onChange={(value) => set("experience", value)}
        empty={{ role: "", company: "", period: "", bullets: [] as string[] }}
        fields={[
          { key: "role", label: "Job title" },
          { key: "company", label: "Company" },
          { key: "period", label: "Dates" },
          { key: "bullets", label: "Points, one per line", type: "lines" },
        ]}
      />
      <RepeatedFields
        title="Projects"
        itemName="project"
        items={content.projects}
        onChange={(value) => set("projects", value)}
        empty={{ name: "", description: "", tech: [] as string[] }}
        fields={[
          { key: "name", label: "Name" },
          { key: "description", label: "Description", type: "area" },
          { key: "tech", label: "Technologies, separated by commas", type: "commas" },
        ]}
      />
      <RepeatedFields
        title="Education"
        itemName="education"
        items={content.education}
        onChange={(value) => set("education", value)}
        empty={{ degree: "", school: "", period: "" }}
        fields={[
          { key: "degree", label: "Degree" },
          { key: "school", label: "School" },
          { key: "period", label: "Dates" },
        ]}
      />
      <div className="space-y-3 border-t border-border pt-4">
        <ListField
          label="Technical skills, separated by commas"
          by="commas"
          items={content.skills.technical}
          onChange={(technical) => set("skills", { ...content.skills, technical })}
        />
        <ListField
          label="Other skills, separated by commas"
          by="commas"
          items={content.skills.soft}
          onChange={(soft) => set("skills", { ...content.skills, soft })}
        />
        <TextAreaField
          label="Certifications, one per line"
          value={details.certifications}
          onChange={detail("certifications")}
          rows={2}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className="btn-primary hover:btn-primary-hover text-sm disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save changes
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className="btn-ghost text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}
