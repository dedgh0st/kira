import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import {
  covers,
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
  logo: (file: File) => void;
}) {
  const layout = plan(d);
  function change(key: string, fields: Partial<Section>) {
    patch({ layout: layout.map((s) => (s.key === key ? { ...s, ...fields } : s)) });
  }
  function shift(i: number, delta: number) {
    const next = layout.slice();
    next.splice(i + delta, 0, ...next.splice(i, 1));
    patch({ layout: next });
  }
  return (
    <>
      <div>
        <small className="eyebrow">PDF & Word</small>
        <h1>Report design</h1>
      </div>
      <div className="panel stack">
        <h2>Cover</h2>
        <div className="grid grid-cols-3 gap-2">
          {covers.map((name) => (
            <button
              type="button"
              key={name}
              className="cover-choice"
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
        <div className="duo">
          <Field name="Company or studio" value={d.brand} update={(brand) => patch({ brand })} />
          <Field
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
        <label className="row">
          <input
            type="checkbox"
            checked={d.contents}
            onChange={(e) => patch({ contents: e.target.checked })}
          />
          Include table of contents
        </label>
      </div>
      <div className="panel stack">
        <h2>Report sections</h2>
        <p>Edit section text in Overview. Hidden and empty sections stay out of exports.</p>
        {layout.map((s, i) => (
          <div className="layout-row" data-hidden={s.hidden} key={s.key}>
            <input
              aria-label={"Section " + (i + 1) + " title"}
              maxLength={120}
              value={s.title}
              onChange={(e) => change(s.key, { title: e.target.value })}
            />
            <button
              type="button"
              disabled={!i}
              title={"Move up " + s.title}
              onClick={() => shift(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              disabled={i === layout.length - 1}
              title={"Move down " + s.title}
              onClick={() => shift(i, 1)}
            >
              <ArrowDown />
            </button>
            <button
              type="button"
              disabled={requiredSection(s.key, d.mode === "Bounty")}
              title={(s.hidden ? "Show " : "Hide ") + s.title}
              onClick={() => change(s.key, { hidden: !s.hidden })}
            >
              {s.hidden ? <EyeOff /> : <Eye />}
            </button>
            {!Object.hasOwn(sectionNames, s.key) && (
              <button
                type="button"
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
