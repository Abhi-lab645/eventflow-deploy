"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowUp, Eye, Loader2, Plus, Save, Trash2, Users } from "lucide-react";
import { AppShell } from "../../../../components/layout/AppShell";
import { eventsClient, type EventDetailItem } from "../../../../lib/events/client";
import { registrationsClient } from "../../../../lib/registrations/client";
import type { RegistrationFormDto, RegistrationQuestionInput } from "@eventflow/shared";

const questionTypes = ["TEXT", "TEXTAREA", "NUMBER", "SINGLE_SELECT", "MULTI_SELECT", "BOOLEAN"] as const;
type DraftQuestion = { questionText: string; questionType: RegistrationQuestionInput["questionType"]; isRequired: boolean; options: string };

function localDateTime(value?: string | number) {
  const date = value ? new Date(value) : new Date(Date.now() + 60_000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export default function RegistrationFormBuilderPage() {
  const params = useParams<{ eventId: string }>();
  const [event, setEvent] = useState<EventDetailItem | null>(null);
  const [form, setForm] = useState<RegistrationFormDto | null>(null);
  const [title, setTitle] = useState("Event Registration");
  const [description, setDescription] = useState("");
  const [openAt, setOpenAt] = useState(localDateTime(Date.now() - 60_000));
  const [closeAt, setCloseAt] = useState(localDateTime(Date.now() + 86_400_000));
  const [capacity, setCapacity] = useState("");
  const [question, setQuestion] = useState<DraftQuestion>({ questionText: "", questionType: "TEXT", isRequired: true, options: "" });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const loadedEvent = await eventsClient.getEvent(params.eventId);
        const loadedForm = await registrationsClient.getForm(loadedEvent.id);
        if (!active) return;
        setEvent(loadedEvent);
        if (loadedForm.form) {
          setForm(loadedForm.form);
          setTitle(loadedForm.form.title);
          setDescription(loadedForm.form.description ?? "");
          setOpenAt(localDateTime(loadedForm.form.openAt));
          setCloseAt(localDateTime(loadedForm.form.closeAt));
          setCapacity(loadedForm.form.maxRegistrations?.toString() ?? "");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load the registration form.");
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [params.eventId]);

  async function saveDraft() {
    if (!event) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await registrationsClient.saveForm(event.id, {
        title, description: description || null, openAt: new Date(openAt), closeAt: new Date(closeAt),
        maxRegistrations: capacity ? Number(capacity) : null,
        isGroupRegistrationAllowed: false, minGroupSize: 1, maxGroupSize: 1,
      });
      setForm(result.form); setNotice("Draft saved. The form is unpublished until you publish it.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save draft."); }
    finally { setBusy(false); }
  }

  async function addQuestion() {
    if (!form) { setError("Save the form details before adding questions."); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      const options = question.options.split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
        const [left, ...rest] = entry.split("=");
        const label = left!.trim();
        return { optionLabel: label, optionValue: (rest.join("=").trim() || label.toLocaleLowerCase().replace(/\s+/g, "-")) };
      });
      const saved = await registrationsClient.addQuestion(form.id, { questionText: question.questionText, questionType: question.questionType, isRequired: question.isRequired, options });
      setForm(saved.form); setQuestion({ questionText: "", questionType: "TEXT", isRequired: true, options: "" }); setNotice("Question added to the saved draft.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add question."); }
    finally { setBusy(false); }
  }

  async function moveQuestion(index: number, direction: -1 | 1) {
    if (!form) return;
    const reordered = [...form.questions];
    const next = index + direction;
    if (next < 0 || next >= reordered.length) return;
    [reordered[index], reordered[next]] = [reordered[next]!, reordered[index]!];
    setBusy(true); setError(null);
    try { setForm((await registrationsClient.reorderQuestions(form.id, reordered.map((item) => item.id))).form); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not reorder questions."); }
    finally { setBusy(false); }
  }

  async function removeQuestion(id: string) {
    if (!form || !window.confirm("Remove this unanswered question from the draft?")) return;
    setBusy(true); setError(null);
    try { setForm((await registrationsClient.removeQuestion(id)).form); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove question."); }
    finally { setBusy(false); }
  }

  async function setPublished(isPublished: boolean) {
    if (!form) return;
    setBusy(true); setError(null); setNotice(null);
    try { setForm((await registrationsClient.publish(form.id, isPublished)).form); setNotice(isPublished ? "Registration form published." : "Registration form unpublished."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update publication status."); }
    finally { setBusy(false); }
  }

  if (loading) return <AppShell title="Registration form"><div className="flex min-h-64 items-center justify-center text-ef-textMuted"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading form…</div></AppShell>;
  return <AppShell title="Registration form">
    <div className="mx-auto mt-6 max-w-5xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-sm font-semibold text-ef-plum">PARTICIPANT WORKSPACE</p><h1 className="mt-1 text-2xl font-semibold text-ef-text">Registration form builder</h1><p className="mt-1 text-sm text-ef-textMuted">Create a draft, preview it, then publish when it is ready.</p></div>
        <div className="flex gap-2">
          {event && <Link className="rounded-lg border border-ef-border px-3 py-2 text-sm text-ef-text hover:bg-ef-surfaceSecondary" href={`/events/${event.id}/registrations`}><Users className="mr-1 inline h-4 w-4" />View registrations</Link>}
          <button onClick={() => setPreview((value) => !value)} className="rounded-lg border border-ef-border px-3 py-2 text-sm text-ef-text hover:bg-ef-surfaceSecondary"><Eye className="mr-1 inline h-4 w-4" />{preview ? "Close preview" : "Preview"}</button>
        </div>
      </header>
      {error && <div role="alert" className="rounded-xl border border-ef-coral/30 bg-ef-coral/10 p-3 text-sm text-ef-coral">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-ef-sage/50 bg-ef-sage p-3 text-sm text-ef-sageFg">{notice}</div>}
      <section className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <div className="space-y-5 rounded-2xl border border-ef-border bg-ef-surface p-5 shadow-sm">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Form details</h2><span className={`rounded-full px-3 py-1 text-xs font-semibold ${form?.isPublished ? "bg-ef-sage text-ef-sageFg" : "bg-ef-peach text-ef-peachFg"}`}>{form?.isPublished ? "Published" : "Unpublished draft"}</span></div>
          <label className="block text-sm font-medium">Title<input className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block text-sm font-medium">Description<textarea className="mt-1 min-h-24 w-full rounded-lg border border-ef-border bg-ef-bg p-3" maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Opens<input type="datetime-local" className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" value={openAt} onChange={(e) => setOpenAt(e.target.value)} /></label><label className="text-sm font-medium">Closes<input type="datetime-local" className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" value={closeAt} onChange={(e) => setCloseAt(e.target.value)} /></label></div>
          <label className="block max-w-sm text-sm font-medium">Form registration limit<input type="number" min={1} max={1_000_000} className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" placeholder="Use event capacity" value={capacity} onChange={(e) => setCapacity(e.target.value)} /></label>
          <p className="rounded-lg bg-ef-surfaceSecondary p-3 text-sm text-ef-textMuted">Group enrollment and file uploads are disabled until participant-consent and secure file authorization flows are available.</p>
          <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => void saveDraft()} className="rounded-lg bg-ef-primary px-4 py-2.5 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover disabled:opacity-60"><Save className="mr-2 inline h-4 w-4" />Save draft</button>{form && <button disabled={busy || !form.questions.length} onClick={() => void setPublished(!form.isPublished)} className="rounded-lg border border-ef-teal px-4 py-2.5 text-sm font-semibold text-ef-teal hover:bg-ef-sage disabled:opacity-60">{form.isPublished ? "Unpublish" : "Publish form"}</button>}</div>
        </div>
        <div className="space-y-4 rounded-2xl border border-ef-border bg-ef-surface p-5 shadow-sm">
          <div><h2 className="text-lg font-semibold">Add a question</h2><p className="mt-1 text-sm text-ef-textMuted">Answers are validated against the published question set.</p></div>
          <label className="block text-sm font-medium">Question<input maxLength={2000} className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" value={question.questionText} onChange={(e) => setQuestion({ ...question, questionText: e.target.value })} /></label>
          <label className="block text-sm font-medium">Answer type<select className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" value={question.questionType} onChange={(e) => setQuestion({ ...question, questionType: e.target.value as DraftQuestion["questionType"] })}>{questionTypes.map((type) => <option key={type} value={type}>{type.replace("_", " ")}</option>)}</select></label>
          {["SINGLE_SELECT", "MULTI_SELECT"].includes(question.questionType) && <label className="block text-sm font-medium">Options (comma separated; optional value as Label=value)<input className="mt-1 w-full rounded-lg border border-ef-border bg-ef-bg p-3" value={question.options} onChange={(e) => setQuestion({ ...question, options: e.target.value })} /></label>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={question.isRequired} onChange={(e) => setQuestion({ ...question, isRequired: e.target.checked })} />Required</label>
          <button disabled={busy || !form || !question.questionText.trim()} onClick={() => void addQuestion()} className="rounded-lg border border-ef-border px-4 py-2.5 text-sm font-semibold text-ef-teal disabled:opacity-50"><Plus className="mr-2 inline h-4 w-4" />Add question</button>
          {form && <div className="space-y-2 border-t border-ef-border pt-4">{form.questions.map((item, index) => <div key={item.id} className="rounded-lg bg-ef-bg p-3"><div className="flex items-start justify-between gap-3"><div><p className="font-medium">{index + 1}. {item.questionText}</p><p className="mt-1 text-xs text-ef-textMuted">{item.questionType.replace("_", " ")} · {item.isRequired ? "Required" : "Optional"}</p></div><div className="flex gap-1"><button aria-label="Move up" disabled={busy || index === 0 || form.isPublished} onClick={() => void moveQuestion(index, -1)} className="rounded p-1 text-ef-textMuted disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button><button aria-label="Move down" disabled={busy || index === form.questions.length - 1 || form.isPublished} onClick={() => void moveQuestion(index, 1)} className="rounded p-1 text-ef-textMuted disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button><button aria-label="Remove question" disabled={busy || form.isPublished} onClick={() => void removeQuestion(item.id)} className="rounded p-1 text-ef-coral disabled:opacity-30"><Trash2 className="h-4 w-4" /></button></div></div></div>)}</div>}
        </div>
      </section>
      {preview && <section aria-label="Form preview" className="rounded-2xl border border-ef-border bg-ef-surface p-6"><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1 text-sm text-ef-textMuted">{description}</p>{form?.questions.map((item) => <div key={item.id} className="mt-4"><label className="text-sm font-medium">{item.questionText}{item.isRequired && <span aria-label="required"> *</span>}</label><div className="mt-1 rounded-lg border border-dashed border-ef-border bg-ef-bg p-3 text-sm text-ef-textMuted">{item.questionType.replace("_", " ")} response preview</div></div>)}</section>}
      {event && <p className="text-sm"><Link className="text-ef-teal underline" href={`/events/${event.id}`}>Return to event</Link></p>}
    </div>
  </AppShell>;
}
