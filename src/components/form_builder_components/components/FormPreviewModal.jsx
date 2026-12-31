import React, { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import SignatureCapture from "./SignatureCapture";
import AnswerPreview from "./AnswerPreview";
import { evaluateFormRules, validatePage, collectActiveAnswers } from "../utils/ruleEngine";

const getOption = (option) => option && typeof option === "object"
  ? { label: String(option.label ?? option.value ?? ""), value: String(option.value ?? option.label ?? "") }
  : { label: String(option ?? ""), value: String(option ?? "") };

export default function FormPreviewModal({ open, onClose, form, onSubmit }) {
  const [answers, setAnswers] = useState({});
  const [pageIndex, setPageIndex] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reviewStep, setReviewStep] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAnswers({});
    setPageIndex(0);
    setErrors({});
    setSubmitError("");
    setReviewStep(false);
    setSaving(false);
  }, [open, form?.id, form?.updatedAt, form?.title]);

  const ruleState = useMemo(() => evaluateFormRules(form || {}, answers), [form, answers]);
  const visiblePages = useMemo(() => (form?.pages || []).filter(p => ruleState.pages[p.id] !== false), [form, ruleState]);
  const previousVisiblePages = useRef(visiblePages);
  useEffect(() => {
    if (previousVisiblePages.current !== visiblePages) {
      const previouslyActiveId = previousVisiblePages.current[pageIndex]?.id;
      const preservedIndex = previouslyActiveId
        ? visiblePages.findIndex(p => p.id === previouslyActiveId)
        : -1;
      const nextIndex = preservedIndex >= 0
        ? preservedIndex
        : Math.min(pageIndex, Math.max(visiblePages.length - 1, 0));
      if (nextIndex !== pageIndex) setPageIndex(nextIndex);
      previousVisiblePages.current = visiblePages;
    }
  }, [visiblePages, pageIndex]);

  const safePageIndex = Math.min(pageIndex, Math.max(visiblePages.length - 1, 0));
  const page = visiblePages[safePageIndex];
  const activeAnswers = collectActiveAnswers(form || {}, answers, ruleState);
  const reviewEntries = (form?.pages || []).flatMap(p =>
    (p.fields || []).filter(f => Object.prototype.hasOwnProperty.call(activeAnswers, f.key || f.id))
      .map(f => ({ key: f.key || f.id, label: f.label || f.key || f.id, field: f, value: activeAnswers[f.key || f.id] }))
  );
  if (!open) return null;
  const update = (key, value) => { setAnswers(a => ({ ...a, [key]: value })); setErrors({}); setSubmitError(""); };
  const validateCurrentPage = () => {
    const e = page ? validatePage(page, answers, ruleState) : {};
    setErrors(e);
    return e;
  };
  const goNext = () => {
    if (Object.keys(validateCurrentPage()).length) return;
    if (ruleState.navigation) {
      const targetIndex = visiblePages.findIndex(p => p.id === ruleState.navigation);
      // A navigation rule should move forward to its target. Once the respondent
      // reaches that page, allow the normal Next action instead of trapping them.
      if (targetIndex > safePageIndex) { setPageIndex(targetIndex); return; }
    }
    setPageIndex(Math.min(safePageIndex + 1, Math.max(visiblePages.length - 1, 0)));
  };
  const submit = async () => {
    const allErrors = {};
    visiblePages.forEach(p => Object.assign(allErrors, validatePage(p, answers, ruleState)));
    setErrors(allErrors);
    if (Object.keys(allErrors).length) {
      setSubmitError("Please correct the highlighted answers before submitting.");
      const firstInvalidPage = visiblePages.findIndex(p => p.fields.some(f => allErrors[f.key]));
      if (firstInvalidPage >= 0) setPageIndex(firstInvalidPage);
      return;
    }
    setSaving(true);
    try {
      await onSubmit?.(activeAnswers);
      setSubmitError("");
      window.alert(form.completionMessage || "Preview submission saved locally.");
      onClose();
    } catch (e) {
      setSubmitError(e?.message || "Unable to save this preview submission.");
    } finally { setSaving(false); }
  };

  const renderField = (field, inheritedStatus = { visible: true, enabled: true }) => {
    const ownStatus = ruleState.fields[field.id] || { visible: true, enabled: true };
    const status = {
      visible: inheritedStatus.visible && ownStatus.visible,
      enabled: inheritedStatus.enabled && ownStatus.enabled,
    };
    if (field.type === "section") {
      if (!status.visible) return null;
      return <section className="fb-runtime-section" key={field.id}>
        <h4>{field.label}</h4>{field.helpText}
        <div className="fb-runtime-section-fields">{page.fields.filter(child => child.sectionId === field.id).map(child => renderField(child, status))}</div>
      </section>;
    }
    if (!status.visible) return null;
    // Page-break markers are structural metadata; page navigation is driven by form.pages.
    // They must never appear as respondent-facing text inputs.
    if (field.type === "pagebreak") return null;
    if (["heading","paragraph","divider"].includes(field.type)) {
      if (field.type === "heading") return <h4 key={field.id}>{field.label}</h4>;
      if (field.type === "paragraph") return <p key={field.id}>{field.label}</p>;
      return <hr key={field.id}/>;
    }
    const common = {
      className: "form-control", disabled: !status.enabled,
      value: answers[field.key] ?? (field.type === "checkbox" ? false : ""),
      onChange: e => update(field.key, field.type === "checkbox" ? e.target.checked : e.target.value),
      placeholder: field.placeholder || "",
    };
    let input;
    if (field.type === "textarea") input = <textarea {...common}/>;
    else if (["select","radio","checkboxes","multiselect","multi_select"].includes(field.type)) {
      input = field.type === "radio" || field.type === "checkboxes"
        ? <div className="fb-choice-list">{(field.options || []).map(rawOption => {
          const option = getOption(rawOption);
          return <label key={option.value}>
            <input type={field.type === "radio" ? "radio" : "checkbox"} name={field.key}
              checked={field.type === "radio" ? answers[field.key] === option.value : (answers[field.key] || []).includes(option.value)}
              onChange={e => update(field.key, field.type === "radio" ? option.value : e.target.checked ? [...(answers[field.key] || []), option.value] : (answers[field.key] || []).filter(x => x !== option.value))}
              disabled={!status.enabled}/> {option.label}</label>;
        })}</div>
        : <select {...common} multiple={["multiselect","multi_select"].includes(field.type)}
          onChange={e => update(field.key, ["multiselect","multi_select"].includes(field.type) ? Array.from(e.target.selectedOptions).map(o => o.value) : e.target.value)}>
          {!["multiselect","multi_select"].includes(field.type) && <option value="">Select an option</option>}
          {(field.options || []).map(rawOption => {
            const option = getOption(rawOption);
            return <option key={option.value} value={option.value}>{option.label}</option>;
          })}
        </select>;
    } else if (["date","time","datetime"].includes(field.type)) {
      input = <input {...common} type={field.type === "datetime" ? "datetime-local" : field.type}
        min={field.validation?.minDate || undefined} max={field.validation?.maxDate || undefined}/>;
    } else if (["file","image","pdf"].includes(field.type)) {
      const selectedFiles = answers[field.key] || [];
      input = <div className="fb-upload-live">
        <input className="form-control" type="file"
          accept={(field.allowedTypes?.length ? field.allowedTypes : field.type === "image" ? ["image/*"] : field.type === "pdf" ? [".pdf", "application/pdf"] : []).join(",")}
          multiple={field.multipleFiles === true}
          disabled={!status.enabled}
          onChange={e => {
            const selected = Array.from(e.target.files || []);
            const maxFiles = field.multipleFiles ? Number(field.maxFiles || 1) : 1;
            const maxBytes = Number(field.maxFileSizeMb || 10) * 1024 * 1024;
            const configuredTypes = Array.isArray(field.allowedTypes) ? field.allowedTypes : [];
            const allowed = (configuredTypes.length ? configuredTypes : field.type === "image" ? ["image/*"] : field.type === "pdf" ? [".pdf", "application/pdf"] : []).map(x => String(x).toLowerCase().trim());
            const isAllowed = file => !allowed.length || allowed.some(rule => rule.startsWith(".")
              ? file.name.toLowerCase().endsWith(rule)
              : rule.endsWith("/*") ? file.type.toLowerCase().startsWith(rule.slice(0, -1))
              : file.type.toLowerCase() === rule);
            const existing = field.multipleFiles === true
              ? (Array.isArray(answers[field.key]) ? answers[field.key] : [])
              : [];
            if (existing.length + selected.length > maxFiles) {
              setErrors(old => ({ ...old, [field.key]: [`Select no more than ${maxFiles} file(s) in total.`] }));
              e.target.value = "";
              return;
            }
            const invalid = selected.find(file => file.size > maxBytes || !isAllowed(file));
            if (invalid) {
              setErrors(old => ({ ...old, [field.key]: [`${invalid.name} is not an allowed file or exceeds the ${field.maxFileSizeMb || 10} MB limit.`] }));
              e.target.value = "";
              return;
            }
            update(field.key, [...existing, ...selected].map(file => ({ name: file.name, size: file.size, type: file.type, lastModified: file.lastModified })));
            e.target.value = "";
          }}/>
        {selectedFiles.length > 0 && <ul className="fb-upload-file-list">{selectedFiles.map((file, index) =>
          <li key={`${file.name}-${file.lastModified || index}`}><span>{file.name} <small>({(file.size / (1024 * 1024)).toFixed(2)} MB)</small></span>
            <button type="button" disabled={!status.enabled} onClick={() => update(field.key, selectedFiles.filter((_, i) => i !== index))}>Remove</button>
          </li>)}</ul>}
        {field.uploadInstructions && <small>{field.uploadInstructions}</small>}
      </div>;
    } else if (field.type === "address") {
      const parts = field.addressFields || ["street","city","region","postal_code","country"];
      const value = answers[field.key] || {};
      input = <div className="fb-address-preview">{parts.map(k => <input key={k} className="form-control"
        placeholder={k.replace("_"," ")} disabled={!status.enabled} value={value[k] || ""}
        onChange={e => update(field.key, { ...value, [k]: e.target.value })}/>)}</div>;
    } else if (field.type === "repeatable") {
      input = <RepeatableInput field={field} value={answers[field.key] || []} onChange={v => update(field.key, v)} disabled={!status.enabled}/>;
    } else if (field.type === "signature") {
      input = <SignatureCapture value={answers[field.key] || ""} onChange={value => update(field.key, value)} disabled={!status.enabled}/>;
    } else if (field.type === "checkbox") {
      input = <label><input type="checkbox" checked={!!answers[field.key]} onChange={e => update(field.key,e.target.checked)} disabled={!status.enabled}/> {field.label}</label>;
    } else input = <input {...common} type={field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "phone" ? "tel" : "text"}/>;

    const fieldError = errors[field.key] || [];
    return <div className="fb-runtime-field" key={field.id} style={{ gridColumn: `span ${Math.min(12,Math.max(1,Number(field.columnSpan)||12))}` }}>
      <label>{field.label}{field.required ? " *" : ""}</label>{input}
      {field.helpText && <small>{field.helpText}</small>}
      {fieldError.map(e => <small className="fb-runtime-error" key={e}>{e}</small>)}
    </div>;
  };

  return <div className="fb-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={`fb-preview-modal fb-live-preview ${mobile ? "is-mobile" : ""}`} role="dialog" aria-modal="true" aria-label="Interactive form preview">
      <div className="fb-modal-header"><div><strong>Interactive form preview</strong><small>Try answers, validate pages and submit a local test response.</small></div>
        <div className="fb-preview-tools">
          <button type="button" className={mobile ? "active" : ""} onClick={() => setMobile(v => !v)}><Icon name="smartphone-line"/> {mobile ? "Mobile" : "Desktop"}</button>
          <button type="button" onClick={() => { setAnswers({}); setErrors({}); setPageIndex(0); setSubmitError(""); setReviewStep(false); }}>Reset</button>
          <button type="button" onClick={onClose} aria-label="Close preview"><Icon name="close-line"/></button>
        </div>
      </div>
      <div className="fb-preview-content"><div className="fb-preview-form">
        <span className="fb-form-kicker">{(form.category || "General").toUpperCase()}</span><h2>{form.title}</h2><p>{form.description}</p>
        {form.settings?.showProgress !== false && visiblePages.length > 0 && <div className="fb-preview-progress"><span style={{ width: `${((safePageIndex+1)/visiblePages.length)*100}%` }}/></div>}
        {!reviewStep && visiblePages.length === 0 && (
          <div className="fb-runtime-empty" role="status">
            <strong>No form fields are available to preview.</strong>
            <p>Check that the form schema contains at least one page with fields and that conditional page rules are not hiding every page.</p>
          </div>
        )}
        {reviewStep ? <section className="fb-preview-review">
          <h5>Review your answers</h5>
          <p>Check your active answers before completing this preview.</p>
          {reviewEntries.length ? reviewEntries.map(entry => <div className="fb-review-item" key={entry.key}>
            <strong>{entry.label}</strong>
            <div className="fb-review-answer"><AnswerPreview field={entry.field} value={entry.value} /></div>
          </div>) : <p>No active answers have been entered.</p>}
        </section> : page && <><h5>{page.title}</h5>{page.description && <p>{page.description}</p>}
          <div className="fb-runtime-grid">{page.fields.filter(field => !field.sectionId).map((field) => renderField(field))}</div></>}
        {Object.keys(errors).length > 0 && <p className="fb-runtime-error">Please review the highlighted fields.</p>}
        {submitError && <p className="fb-runtime-error">{submitError}</p>}
        <div className="fb-preview-nav">
          <button type="button" className="btn btn-light" disabled={!reviewStep && safePageIndex === 0} onClick={() => reviewStep ? setReviewStep(false) : setPageIndex(Math.max(0,safePageIndex-1))}>{reviewStep ? "Back to form" : "Previous"}</button>
          {reviewStep
            ? <button type="button" className="btn btn-primary" disabled={saving} onClick={submit}>{saving ? "Saving…" : "Confirm preview response"}</button>
            : safePageIndex < visiblePages.length-1
              ? <button type="button" className="btn btn-primary" onClick={goNext}>Next</button>
              : <button type="button" className="btn btn-primary" disabled={!page} onClick={() => { if (!Object.keys(validateCurrentPage()).length) setReviewStep(true); }}>Review answers</button>}
        </div>
        <details className="fb-preview-debug"><summary>Preview state (for rule testing)</summary><pre>{JSON.stringify({ answers, ruleState },null,2)}</pre></details>
      </div></div>
    </div>
  </div>;
}

function RepeatableInput({ field, value, onChange, disabled = false }) {
  const children = field.children?.length ? field.children : [{ key: "value", label: field.itemLabel || "Item", type: "text" }];
  const min = Number(field.minItems ?? 0), max = Number(field.maxItems || 5);
  return <div className="fb-repeatable-live">
    {value.map((row, i) => <div className="fb-repeatable-row" key={i}>
      {children.map(child => <label key={child.key}>{child.label}<input className="form-control"
        type={child.type === "number" ? "number" : child.type === "date" ? "date" : child.type === "email" ? "email" : "text"}
        required={child.required === true} disabled={disabled}
        value={row[child.key] || ""} onChange={e => onChange(value.map((v, j) => j === i ? { ...v, [child.key]: e.target.value } : v))}/></label>)}
      <button type="button" disabled={disabled || value.length <= min} onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove item</button>
    </div>)}
    <button type="button" disabled={disabled || value.length >= max} onClick={() => onChange([...value, Object.fromEntries(children.map(c => [c.key, ""]))])}>+ Add item</button>
  </div>;
}
