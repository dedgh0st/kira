import { useState } from "react";
import { Calculator, Check, Plus, X } from "lucide-react";
import {
  metrics,
  parseVector,
  buildVector,
  axes,
  cwes,
  cweName,
  categories,
  suggestions,
  sources,
  type Generation,
} from "@/lib/classification";
import { nextCode, rating, score, type Finding, type Report } from "@/lib/model";
import { Modal, Field } from "./ui/common";
import { Button } from "./ui/button";

function CalculatorDialog({
  initial,
  apply,
  close,
}: {
  initial: string;
  apply: (vector: string) => void;
  close: () => void;
}) {
  const parsed = parseVector(initial);
  const [generation, switchTo] = useState<Generation>(parsed?.generation ?? "4.0");
  const [values, pick] = useState<Record<string, string>>(parsed?.selected ?? {});
  const vector = buildVector(generation, values);
  const result = score(vector);
  const groups = metrics[generation];
  const remaining = groups.filter((m) => !values[m.key]).length;
  return (
    <Modal title="CVSS calculator" close={close}>
      <div className="stack calculator">
        <div className="row spread wrap">
          <div className="segments">
            {(["3.1", "4.0"] as const).map((v) => (
              <button
                type="button"
                key={v}
                aria-pressed={generation === v}
                onClick={() => {
                  if (v !== generation) {
                    switchTo(v);
                    pick(v === parsed?.generation ? parsed.selected : {});
                  }
                }}
              >
                CVSS {v}
              </button>
            ))}
          </div>
          <strong aria-live="polite" className="row">
            {result ? (
              <>
                <i className={result.level} />
                {result.value} · {result.level}
              </>
            ) : (
              remaining + " metrics left"
            )}
          </strong>
        </div>
        <div className="metrics-list">
          {groups.map(({ key, name, options }) => (
            <fieldset key={key}>
              <legend>
                {name} <small>{key}</small>
              </legend>
              <div className="row wrap">
                {Object.entries(options).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={values[key] === code}
                    onClick={() => pick({ ...values, [key]: code })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <code>{vector || "Choose every base metric to calculate a score."}</code>
        <div className="row spread">
          <Button variant="outline" onClick={() => pick({})}>
            Reset
          </Button>
          <Button disabled={!result} onClick={() => apply(vector)}>
            <Check />
            Apply vector
          </Button>
        </div>
      </div>
    </Modal>
  );
}

type Props = { f: Finding; change: (fields: Partial<Finding>) => void };
export function Scoring({ f, change }: Props) {
  const [visible, open] = useState(false);
  return (
    <div className="score-box">
      <div className="row spread wrap">
        <strong>CVSS base score</strong>
        <Button variant="outline" onClick={() => open(true)}>
          <Calculator />
          Calculator
        </Button>
      </div>
      <input
        aria-label="CVSS 3.1 or 4.0 base vector (optional)"
        data-review="vector"
        value={f.vector}
        placeholder="Paste a CVSS 3.1 or 4.0 vector"
        maxLength={256}
        onChange={(e) => change({ vector: e.target.value })}
      />
      {f.vector && (
        <div className="row spread mt-2">
          {score(f.vector) ? (
            <strong>{rating(f)}</strong>
          ) : (
            <span role="alert">Incomplete or invalid base vector</span>
          )}
          <Button variant="ghost" onClick={() => change({ vector: "" })}>
            Clear vector
          </Button>
        </div>
      )}
      {visible && (
        <CalculatorDialog
          initial={f.vector}
          close={() => open(false)}
          apply={(vector) => {
            change({ vector });
            open(false);
          }}
        />
      )}
    </div>
  );
}

export function Identity({ d, f, change }: { d: Report } & Props) {
  return (
    <>
      <div className="id-control">
        <label>
          Finding ID
          <input
            data-review="code"
            value={f.code}
            maxLength={40}
            placeholder="Automatic · F1, F2, …"
            onChange={(e) => change({ code: e.target.value })}
          />
        </label>
        <Button variant="outline" onClick={() => change({ code: nextCode(d) })}>
          Generate ID
        </Button>
      </div>
      {f.code &&
        d.findings.some(
          (x, i) =>
            x.id !== f.id &&
            (x.code.trim() || "F" + (i + 1)).toUpperCase() === f.code.trim().toUpperCase(),
        ) && <small role="alert">This ID is already used in this report.</small>}
      <div>
        <Field
          reviewKey="asset"
          name="Affected assets or endpoints"
          rows={2}
          value={f.asset}
          update={(asset) => change({ asset })}
        />
        {f.extraAssets.map((value, i) => (
          <div className="row" key={"asset" + i}>
            <input
              data-review={"asset-" + i}
              aria-label={"Affected asset " + (i + 2)}
              value={value}
              maxLength={2048}
              onChange={(e) =>
                change({ extraAssets: f.extraAssets.map((x, j) => (j === i ? e.target.value : x)) })
              }
            />
            <Button
              variant="ghost"
              size="icon"
              title={"Remove asset " + (i + 2)}
              onClick={() => change({ extraAssets: f.extraAssets.filter((_, j) => j !== i) })}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          className="mt-2"
          disabled={f.extraAssets.length >= 99}
          variant="outline"
          onClick={() => change({ extraAssets: [...f.extraAssets, ""] })}
        >
          <Plus />
          Add asset
        </Button>
      </div>
    </>
  );
}
const aliases: Record<string, string> = {
  "79": "xss cross site scripting",
  "89": "sqli",
  "352": "csrf",
  "918": "ssrf",
  "639": "idor",
  "611": "xxe",
};
function Weakness({ f, change }: Props) {
  const [query, search] = useState("");
  const [visible, show] = useState(false);
  const [index, highlight] = useState(0);
  const text = query
    .trim()
    .toLowerCase()
    .replace(/^cwe[- ]?/, "");
  const options = Object.keys(cwes)
    .filter(
      (id) =>
        id.startsWith(text) || cwes[id].toLowerCase().includes(text) || aliases[id]?.includes(text),
    )
    .slice(0, 30);
  function choose(id: string) {
    const suggested = suggestions(id);
    change({ cwe: id, owasp: suggested.length === 1 ? suggested[0] : "" });
    show(false);
    search("");
    highlight(0);
  }
  return (
    <fieldset
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) show(false);
      }}
    >
      <legend className="field-label">CWE weakness</legend>
      {f.cwe ? (
        <div className="row spread selected-cwe">
          <span>{cweName(f.cwe)}</span>
          <Button
            size="icon"
            title="Clear CWE"
            variant="ghost"
            onClick={() => {
              change({ cwe: "", owasp: "" });
              search("");
            }}
          >
            <X />
          </Button>
        </div>
      ) : (
        <>
          <input
            aria-label="Search CWE"
            autoComplete="off"
            placeholder="Search by ID or name"
            value={query}
            onFocus={() => show(true)}
            onChange={(e) => {
              search(e.target.value);
              highlight(0);
              show(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") show(false);
              if (visible && options.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                const next =
                  (index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
                highlight(next);
                document
                  .getElementById("weakness-" + options[next])
                  ?.scrollIntoView({ block: "nearest" });
              }
              if (e.key === "Enter" && options.length && visible) {
                e.preventDefault();
                choose(options[index]);
              }
            }}
          />
          {visible && (
            <div className="cwe-options">
              {options.map((id, i) => (
                <button
                  onMouseDown={(event) => event.preventDefault()}
                  id={"weakness-" + id}
                  data-highlight={i === index}
                  key={id}
                  type="button"
                  onClick={() => choose(id)}
                >
                  <strong>CWE-{id}</strong>
                  <span>{cwes[id]}</span>
                </button>
              ))}
              {!options.length && <p>No matches. Try a CWE number or a shorter name.</p>}
              <Button variant="ghost" onClick={() => show(false)}>
                Close list
              </Button>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
export function Classification({ f, change }: Props) {
  const suggested = suggestions(f.cwe);
  return (
    <div className="stack categorization">
      <h2>Classification & risk</h2>
      <Weakness f={f} change={change} />
      <div>
        <label>
          OWASP Top 10 · 2025
          <select value={f.owasp} onChange={(e) => change({ owasp: e.target.value })}>
            <option value="">Not mapped</option>
            {Object.entries(categories).map(([id, entry]) => (
              <option key={id} value={id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
        {suggested.length > 0 && (
          <p className="note">
            Suggested from CWE-{f.cwe}: {suggested.join(", ")}. Confirm the category for this
            finding.
          </p>
        )}
      </div>
      <div>
        <div className="duo">
          {(["likelihood", "businessImpact"] as const).map((key) => (
            <label key={key}>
              {key === "likelihood" ? "Likelihood" : "Business impact"}
              <select
                data-review={key}
                value={f[key]}
                onChange={(e) => change({ [key]: e.target.value })}
              >
                <option value="">Not assessed</option>
                {axes.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p className="note">
          Both ratings are needed for the risk matrix. They are independent of CVSS.
        </p>
      </div>
      <details>
        <summary className="note">Classification sources & licenses</summary>
        {sources.map((text) => (
          <p key={text} className="note wrap-anywhere">
            {text}
          </p>
        ))}
      </details>
    </div>
  );
}
