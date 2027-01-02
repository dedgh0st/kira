import { useMoveFeedback } from "./ui/motion";
import { useState } from "react";
import { VariableField, PageControls, SectionGrip } from "./page-controls";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import {
  covers,
  themes,
  plan,
  requiredSection,
  sectionNames,
  type Report,
  type Section,
} from "@/lib/model";
import { imageURL } from "@/lib/client";
import { Field } from "./ui/common";
import { Button } from "./ui/button";

export default function Design({
  d,
  patch,
  logo,
}: {
  d: Report;
  patch: (v: Partial<Report>) => void;
  logo?: (file: File) => void;
}) {
  const [over, hover] = useState<number>();
  const layout = plan(d);
  function change(key: string, fields: Partial<Section>) {
    patch({ layout: layout.map((s) => (s.key === key ? { ...s, ...fields } : s)) });
  }
  const rememberMove = useMoveFeedback();
  function shift(i: number, delta: number) {
    rememberMove(`[data-section-index="${i}"]`);
    const next = layout.slice();
    next.splice(i + delta, 0, ...next.splice(i, 1));
    patch({ layout: next });
  }
  return (
    <>
      {logo && (
        <div>
          <small className="eyebrow">PDF & Word</small>
          <h1>Report design</h1>
        </div>
      )}
      <div className="panel stack">
        <h2>Visual template</h2>
        <div className="grid grid-cols-3 gap-2">
          {themes.map((name) => (
            <button
              type="button"
              key={name}
              className="cover-choice"
              aria-label={name}
              aria-pressed={d.theme === name}
              onClick={() =>
                patch({
                  theme: name,
                  accent:
                    name === "Minimal" ? "#333B41" : name === "Midnight" ? "#166897" : "#007765",
                  cover: "Signature",
                })
              }
            >
              <span className={"sample-cover " + name}>
                <b>Aa</b>
                <br />
                ━━━━
                <br />
                ━━━
              </span>
              {name}
            </button>
          ))}
        </div>
        <small>
          Choosing a template resets the accent and cover layout. You can customize both below.
        </small>
        <h2>Cover layout</h2>
        <div className="grid grid-cols-3 gap-2">
          {covers.map((name) => (
            <button
              type="button"
              key={name}
              className="cover-choice"
              aria-label={name}
              aria-pressed={d.cover === name}
              onClick={() => patch({ cover: name })}
            >
              <span
                style={{
                  color: d.accent,
                  borderTopWidth: name === "Signature" ? 6 : 0,
                  textAlign: name === "Classic" ? "center" : "left",
                  paddingTop: name === "Compact" ? 8 : 24,
                }}
              >
                <b>Aa</b>
                <br />
                ━━━━
                <br />
                ━━━
              </span>
              {name}
            </button>
          ))}
        </div>
        <VariableField
          reviewKey="coverTitle"
          name="Cover title"
          max={140}
          placeholder="Use report title"
          value={d.coverTitle ?? ""}
          update={(coverTitle) => patch({ coverTitle })}
        />
        <VariableField
          reviewKey="subtitle"
          name="Subtitle"
          max={180}
          placeholder="Optional cover subtitle"
          value={d.subtitle ?? ""}
          update={(subtitle) => patch({ subtitle })}
        />
        <div className="duo">
          <Field
            reviewKey="brand"
            name="Company or studio"
            value={d.brand}
            update={(brand) => patch({ brand })}
          />
          <Field
            reviewKey="classification"
            name="Classification"
            value={d.classification}
            update={(classification) => patch({ classification })}
          />
        </div>
        <div className="row">
          <label>
            Accent color{" "}
            <input
              type="color"
              value={d.accent}
              onChange={(e) => patch({ accent: e.target.value })}
            />
          </label>
          {["#007765", "#274694", "#713BB3", "#A13C25", "#182527"].map((accent) => (
            <button
              key={accent}
              className="size-6 rounded-full"
              style={{ background: accent }}
              type="button"
              aria-label={"Use " + accent}
              onClick={() => patch({ accent })}
            />
          ))}
        </div>
        {logo && (
          <div className="row">
            {d.logo && (
              <>
                <img alt="Current logo" className="max-w-32 max-h-12" src={imageURL(d.logo)} />
                <Button variant="outline" onClick={() => patch({ logo: undefined })}>
                  Remove logo
                </Button>
              </>
            )}
            <label>
              Logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) logo(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}
        <label className="row">
          <input
            type="checkbox"
            checked={d.contents}
            onChange={(e) => patch({ contents: e.target.checked })}
          />
          Include table of contents
        </label>
      </div>
      <PageControls d={d} patch={patch} />
      <div className="panel stack">
        <h2>Page details</h2>
        <small>For PDF and Word. Leave a field blank to hide its text.</small>
        <VariableField
          reviewKey="header"
          name="Header"
          max={90}
          value={d.header ?? ""}
          placeholder="Automatic · brand and classification"
          update={(header) => patch({ header })}
        />
        <VariableField
          reviewKey="footer"
          name="Footer"
          max={90}
          value={d.footer ?? ""}
          placeholder="Automatic · report type or ID and version"
          update={(footer) => patch({ footer })}
        />
        <Button variant="outline" onClick={() => patch({ header: undefined, footer: undefined })}>
          Restore automatic header and footer
        </Button>
        <label>
          Watermark
          <input
            maxLength={36}
            data-review="watermark"
            value={d.watermark}
            onChange={(e) => patch({ watermark: e.target.value })}
            placeholder="e.g. INTERNAL"
          />
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={d.pageNumbers}
            onChange={(e) => patch({ pageNumbers: e.target.checked })}
          />
          Show page numbers
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={d.analytics}
            onChange={(e) => patch({ analytics: e.target.checked })}
          />
          Include severity chart, risk matrix and finding summary
        </label>
      </div>
      <div className="panel stack">
        <h2>Document control</h2>
        <VariableField
          reviewKey="confidentiality"
          name="Confidentiality notice"
          rows={3}
          max={700}
          value={d.confidentiality ?? ""}
          placeholder="Optional notice after the cover"
          update={(confidentiality) => patch({ confidentiality })}
        />
        <small>
          Displayed in PDF and Word. Bounty Markdown omits the author variable and document
          settings.
        </small>
        {logo && (
          <label>
            Document ID
            <input
              maxLength={48}
              data-review="documentId"
              value={d.documentId}
              onChange={(e) => patch({ documentId: e.target.value })}
            />
          </label>
        )}
        <label className="row">
          <input
            type="checkbox"
            checked={d.control}
            onChange={(e) => patch({ control: e.target.checked })}
          />
          Publish document control and revision history
        </label>
        {logo && d.control && (
          <>
            <label>
              Reviewed by
              <input
                maxLength={80}
                data-review="reviewedBy"
                value={d.reviewedBy}
                onChange={(e) => patch({ reviewedBy: e.target.value })}
              />
            </label>
            <label>
              Revision note
              <textarea
                rows={2}
                maxLength={220}
                data-review="revisionNote"
                value={d.revisionNote}
                onChange={(e) => patch({ revisionNote: e.target.value })}
              />
            </label>
            <small>
              PDF and Word include previous final versions, authors and published change notes.
              Review the history in Preview before sharing.
            </small>
          </>
        )}
      </div>
      <div className="panel stack">
        <h2>Report sections</h2>
        <p>
          {logo ? "Edit section text in Overview." : "Add reusable plain text below each heading."}{" "}
          Hidden and empty sections stay out of exports.
        </p>
        {layout.map((s, i) => (
          <div key={s.key} className="section-edit" data-section-index={i} data-target={over === i}>
            <div className="layout-row" data-hidden={s.hidden}>
              <SectionGrip
                title={s.title}
                index={i}
                hover={hover}
                drop={(to) => shift(i, to - i)}
              />
              <input
                aria-label={"Section " + (i + 1) + " title"}
                maxLength={120}
                data-review={"section-" + s.key}
                value={s.title}
                onChange={(e) => change(s.key, { title: e.target.value })}
              />
              <button
                type="button"
                disabled={!i}
                aria-label={"Move up " + s.title}
                title={"Move up " + s.title}
                onClick={() => shift(i, -1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                disabled={i === layout.length - 1}
                aria-label={"Move down " + s.title}
                title={"Move down " + s.title}
                onClick={() => shift(i, 1)}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                disabled={requiredSection(s.key, d.mode === "Bounty")}
                data-review={"visibility-" + s.key}
                aria-label={(s.hidden ? "Show " : "Hide ") + s.title}
                title={(s.hidden ? "Show " : "Hide ") + s.title}
                onClick={() => change(s.key, { hidden: !s.hidden })}
              >
                {s.hidden ? <EyeOff /> : <Eye />}
              </button>
              {!Object.hasOwn(sectionNames, s.key) && (
                <button
                  type="button"
                  aria-label={"Remove " + s.title}
                  title={"Remove " + s.title}
                  onClick={() => {
                    if (confirm("Delete this section and its text?"))
                      patch({ layout: layout.filter((x) => x.key !== s.key) });
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
            <label className="row break-toggle">
              <input
                type="checkbox"
                aria-label={"New page before " + s.title}
                checked={!!s.pageBreak}
                disabled={s.hidden}
                onChange={(e) => change(s.key, { pageBreak: e.target.checked })}
              />
              Start on a new page
            </label>
            {!logo && s.key !== "findings" && (
              <VariableField
                compact
                name={s.title + " starter text"}
                max={4000}
                rows={2}
                placeholder="Optional starter text"
                value={typeof s.body === "string" ? s.body : ""}
                update={(body) => change(s.key, { body })}
              />
            )}
          </div>
        ))}
        <Button
          variant="outline"
          disabled={layout.length >= 40}
          onClick={() =>
            patch({
              layout: [
                ...layout,
                { key: crypto.randomUUID(), title: "New section", hidden: false, body: "" },
              ],
            })
          }
        >
          <Plus />
          Add section
        </Button>
      </div>
    </>
  );
}
