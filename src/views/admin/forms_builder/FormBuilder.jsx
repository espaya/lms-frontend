import { useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import {
  createForm,
  getForm,
  getApiErrorMessage,
  fromApiSchema,
  publishForm,
  saveFormDraft,
  toApiSchema,
  updateForm as updateFormRequest,
} from "../../../components/form_builder_components/utils/formBuilderApi";
import "../../../components/form_builder_components/styles/form-builder.css";
import {
  FIELD_GROUPS,
  FIELD_DEFAULTS,
} from "../../../components/form_builder_components/config/fieldConfig";
import {
  STORAGE_KEY,
  makeId,
  makePage,
  clone,
  createField as buildField,
} from "../../../components/form_builder_components/utils/formBuilderUtils";
import Icon from "../../../components/form_builder_components/components/Icon";
import FieldPreview from "../../../components/form_builder_components/components/FieldPreview";
import FieldPalette from "../../../components/form_builder_components/components/FieldPalette";
import ConditionalLogicBuilder from "../../../components/form_builder_components/components/ConditionalLogicBuilder";
import FormPreviewModal from "../../../components/form_builder_components/components/FormPreviewModal";
import AdvancedFieldSettings from "../../../components/form_builder_components/components/AdvancedFieldSettings";
import { validateFormSchema } from "../../../components/form_builder_components/utils/ruleEngine";
import {
  getEditableFormVersion,
  getPublishedFormVersion,
  getVersionLabel,
} from "../../../components/form_builder_components/utils/formVersioning";
import {
  cleanupRulesForDeletedField,
  cleanupRulesForDeletedPage,
  detachFieldsFromDeletedSection,
} from "../../../components/form_builder_components/utils/ruleReferenceCleanup";
import {
  readAdminStore,
  writeAdminStore,
} from "../../../components/form_builder_components/utils/adminStore";
import MyHeader from "../../../components/MyHeader";
import Sidebar from "../../../components/Sidebar";
import { useParams } from "react-router-dom";

function persistedValueMatches(actual, expected) {
  if (expected === undefined) return true;
  if ((expected === null || expected === "") &&
      (actual === null || actual === "" || actual === undefined)) return true;
  if (expected === null || typeof expected !== "object") {
    return actual === expected;
  }
  if (Array.isArray(expected)) {
    return Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((item, index) => persistedValueMatches(actual[index], item));
  }
  if (!actual || typeof actual !== "object" || Array.isArray(actual)) return false;
  return Object.keys(expected).every((key) =>
    persistedValueMatches(actual[key], expected[key]),
  );
}

function getPersistedEditableSchema(record) {
  return getEditableFormVersion(record)?.schema || null;
}

/**
 * FirstAccess LMS — Form Builder workspace.
 *
 * FirstAccess LMS — Laravel-backed Form Builder.
 * Drafts and published versions are persisted through the Form Builder API.
 * Local storage remains only as a browser recovery copy.
 */

export default function FormBuilder() {
  const { id: routeFormId } = useParams();
  const requestedFormId =
    routeFormId || new URLSearchParams(window.location.search).get("form");

  const [activeFormId, setActiveFormId] = useState(requestedFormId);

  const [form, setForm] = useState(() => {
    try {
      const requestedId =
        routeFormId || new URLSearchParams(window.location.search).get("form");
      if (requestedId) {
        const existingRecord = readAdminStore().forms.find(
          (item) => String(item.id) === String(requestedId),
        );
        if (existingRecord?.schema) {
          return {
            ...existingRecord.schema,
            title: existingRecord.schema.title || existingRecord.title,
            description:
              existingRecord.schema.description ||
              existingRecord.description ||
              "",
            category:
              existingRecord.schema.category ||
              existingRecord.category ||
              "General",
            completionMessage:
              existingRecord.schema.completion_message ||
              existingRecord.schema.completionMessage ||
              "Thank you. Your response has been submitted.",
            rules: existingRecord.schema.rules || [],
            settings: existingRecord.schema.settings || {
              showProgress: true,
              allowReview: false,
              allowSaveResume: true,
            },
            pages: existingRecord.schema.pages?.length
              ? existingRecord.schema.pages
              : [makePage(1)],
          };
        }
      }
      // A route edit must be hydrated from Laravel, never from the last form
      // that happened to be open in this browser.
      const saved = requestedId ? null : localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          rules: Array.isArray(parsed.rules) ? parsed.rules : [],
          settings: parsed.settings || {
            showProgress: true,
            allowReview: false,
            allowSaveResume: true,
          },
        };
      }
    } catch (error) {
      console.warn("Unable to restore form builder draft", error);
    }
    return {
      title: "Untitled form",
      description:
        "Add a short description to explain the purpose of this form.",
      category: "General",
      completionMessage: "Thank you. Your response has been submitted.",
      rules: [],
      settings: {
        showProgress: true,
        allowReview: false,
        allowSaveResume: true,
      },
      pages: [makePage(1)],
    };
  });

  const [activePageId, setActivePageId] = useState(form.pages[0]?.id);
  const [selectedFieldId, setSelectedFieldId] = useState(null);
  const [activeTab, setActiveTab] = useState("build");
  const [showPreview, setShowPreview] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [loadingServerForm, setLoadingServerForm] = useState(false);
  const [serverFormLoaded, setServerFormLoaded] = useState(false);
  const [serverFormLoadError, setServerFormLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [draggingFieldId, setDraggingFieldId] = useState(null);
  const canvasRef = useRef(null);
  const propertiesEditorRef = useRef(null);

  useEffect(() => {
    setActiveFormId(requestedFormId);
  }, [requestedFormId]);

  useEffect(() => {
    if (
      !serverFormLoaded ||
      serverFormLoadError ||
      String(activeFormId || "") !== String(requestedFormId || "")
    )
      return;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
      setSavedAt(new Date());
    } catch (error) {
      console.warn("Unable to save form builder draft", error);
    }
  }, [
    form,
    serverFormLoaded,
    serverFormLoadError,
    activeFormId,
    requestedFormId,
  ]);

  // Load an existing form from Laravel for /forms/:id/edit or legacy ?form={id}.
  useEffect(() => {
    let cancelled = false;

    async function loadServerForm() {
      setServerFormLoadError("");
      setServerFormLoaded(false);

      if (!activeFormId) {
        setLoadingServerForm(false);
        setServerFormLoaded(true);
        return;
      }

      setLoadingServerForm(true);
      try {
        const record = await getForm(activeFormId);
        if (cancelled) return;

        // The builder edits the newest draft when one exists. Otherwise it
        // starts from the current published version without mutating history.
        const editableVersion = getEditableFormVersion(record);
        const schemaToLoad = editableVersion?.schema;

        if (schemaToLoad) {
          const loaded = fromApiSchema(schemaToLoad);
          // The form resource is authoritative for its current display metadata;
          // the selected version remains authoritative for pages and fields.
          const hydrated = {
            ...loaded,
            title: record.title || loaded.title,
            description: record.description ?? loaded.description ?? "",
            category: record.category || loaded.category || "General",
          };
          setForm((current) => ({ ...current, ...hydrated }));
          setActivePageId(hydrated.pages[0]?.id);
        } else {
          setForm((current) => ({
            ...current,
            title: record.title || current.title,
            description: record.description || "",
            category: record.category || "General",
          }));
        }

        setServerFormLoaded(true);
      } catch (error) {
        if (!cancelled) {
          await Swal.fire({
            icon: "error",
            title: "Unable to load form",
            text: getApiErrorMessage(error),
          });
          setServerFormLoadError(getApiErrorMessage(error));
          setServerFormLoaded(false);
        }
      } finally {
        if (!cancelled) setLoadingServerForm(false);
      }
    }

    loadServerForm();
    return () => {
      cancelled = true;
    };
  }, [activeFormId, loadAttempt]);

  const activePage =
    form.pages.find((page) => page.id === activePageId) || form.pages[0];
  const selectedField =
    activePage?.fields.find((field) => field.id === selectedFieldId) || null;
  const fieldCount = form.pages.reduce(
    (total, page) => total + page.fields.length,
    0,
  );
  const schema = useMemo(
    () => ({
      schema_version: 1,
      title: form.title,
      description: form.description,
      category: form.category,
      completion_message: form.completionMessage,
      rules: form.rules || [],
      settings: form.settings || {
        showProgress: true,
        allowReview: false,
        allowSaveResume: true,
      },
      pages: form.pages.map((page, index) => ({
        id: page.id,
        title: page.title,
        description: page.description,
        order: index,
        fields: page.fields.map((field, order) => ({ ...field, order })),
      })),
    }),
    [form],
  );
  const apiSchema = useMemo(() => toApiSchema(form), [form]);
  const schemaErrors = useMemo(() => validateFormSchema(form), [form]);

  async function ensureServerForm() {
    if (activeFormId) return activeFormId;

    const created = await createForm({
      title: form.title?.trim() || "Untitled form",
      description: form.description || "",
      category: form.category || "General",
    });

    const id = created.id;
    if (!id)
      throw new Error("Laravel created the form but did not return its ID.");

    setActiveFormId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("form", id);
    window.history.replaceState({}, "", url.toString());
    return id;
  }

  async function saveDraftToAdminStore() {
    if (
      requestedFormId &&
      (String(activeFormId || "") !== String(requestedFormId) ||
        !serverFormLoaded ||
        serverFormLoadError)
    ) {
      await Swal.fire({
        icon: "error",
        title: "Form not loaded",
        text:
          serverFormLoadError ||
          "Wait for the existing form to finish loading before saving.",
      });
      return;
    }

    if (!form.title?.trim()) {
      await Swal.fire({
        icon: "warning",
        title: "Form title required",
        text: "Enter a title before saving this form.",
      });
      return;
    }

    setSaving(true);
    try {
      const formId = await ensureServerForm();

      // Persist the schema first, then synchronize the form resource metadata.
      // This applies equally to draft and published forms: editing a published
      // form is saved as a new editable draft, preserving published history.
      await saveFormDraft(formId, apiSchema);
      await updateFormRequest(formId, {
        title: form.title.trim(),
        description: form.description || "",
        category: form.category || "General",
      });

      // Do not report success until Laravel returns the saved schema.
      const refreshedRecord = await getForm(formId);
      const persistedSchema = getPersistedEditableSchema(refreshedRecord);
      if (!persistedSchema || !persistedValueMatches(persistedSchema, apiSchema)) {
        throw new Error(
          "Laravel accepted the save request, but the refreshed form record does not contain the latest schema. The changes have not been verified as persisted. Please check the save-draft API response and backend version handling.",
        );
      }

      await Swal.fire({
        icon: "success",
        title: "Changes saved",
        text: "Your form details and fields have been saved and verified in the FirstAccess database. Published versions remain unchanged; your edits are stored as the latest draft.",
        timer: 2200,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error("Form draft save failed:", error);
      await Swal.fire({
        icon: "error",
        title: "Could not save form",
        text: getApiErrorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  }

  async function publishLocalVersion() {
    if (
      requestedFormId &&
      (String(activeFormId || "") !== String(requestedFormId) ||
        !serverFormLoaded ||
        serverFormLoadError)
    ) {
      await Swal.fire({
        icon: "error",
        title: "Form not loaded",
        text:
          serverFormLoadError ||
          "Wait for the existing form to finish loading before publishing.",
      });
      return;
    }

    const errors = validateFormSchema(form);

    if (errors.length) {
      await Swal.fire({
        icon: "warning",
        title: "Form needs attention",
        html: `<div style="text-align:left">${errors
          .map(
            (error) =>
              `<p>${String(error.message).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char])}</p>`,
          )
          .join("")}</div>`,
      });
      setActiveTab("properties");
      return;
    }

    const confirmed = await Swal.fire({
      icon: "question",
      title: "Publish this form?",
      text: "Publishing creates an immutable version that submissions will reference.",
      showCancelButton: true,
      confirmButtonText: "Publish form",
      cancelButtonText: "Cancel",
    });

    if (!confirmed.isConfirmed) return;

    setPublishing(true);
    try {
      const formId = await ensureServerForm();

      await updateFormRequest(formId, {
        title: form.title.trim(),
        description: form.description || "",
        category: form.category || "General",
      });

      const publishResult = await publishForm(formId, apiSchema);

      // Refresh the authoritative record after publishing. The API response
      // alone may be a message wrapper rather than the persisted version.
      let publishedVersion = null;
      try {
        const refreshedRecord = await getForm(formId);
        publishedVersion = getPublishedFormVersion(refreshedRecord);
      } catch (refreshError) {
        console.warn("Form published, but version history could not be refreshed:", refreshError);
      }

      const versionLabel =
        getVersionLabel(publishedVersion) ||
        getVersionLabel(publishResult?.version || publishResult) ||
        publishResult?.version_number ||
        "";

      await Swal.fire({
        icon: "success",
        title: "Form published",
        text: versionLabel
          ? `${versionLabel} has been published successfully.`
          : "The publish request was accepted. Refresh the form to verify its version history.",
      });
    } catch (error) {
      console.error("Form publishing failed:", error);
      await Swal.fire({
        icon: "error",
        title: "Publishing failed",
        text: getApiErrorMessage(error),
      });
    } finally {
      setPublishing(false);
    }
  }

  function handlePreviewSubmit(answers) {
    const db = readAdminStore();
    const queryId = activeFormId;
    let record = db.forms.find((item) => item.id === queryId);
    if (!record) {
      record = {
        id: queryId || `form_${Date.now()}`,
        title: form.title,
        description: form.description,
        category: form.category,
        status: "draft",
        schema,
        versions: [],
        updatedAt: new Date().toISOString(),
      };
    }
    if (!db.forms.some((item) => item.id === record.id)) {
      db.forms = [record, ...db.forms];
    }
    const submission = {
      id: `submission_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      formId: record.id,
      formTitle: record.title,
      versionId: null,
      version: null,
      previewOnly: true,
      answers,
      files: Object.entries(answers)
        .filter(
          ([key, value]) =>
            Array.isArray(value) &&
            value.every(
              (item) => item && typeof item === "object" && "name" in item,
            ),
        )
        .flatMap(([fieldKey, value]) =>
          value.map((file) => ({ fieldKey, ...file })),
        ),
      status: "submitted",
      submittedAt: new Date().toISOString(),
      reviewHistory: [],
    };
    writeAdminStore({
      ...db,
      submissions: [submission, ...(db.submissions || [])],
      auditLog: [
        {
          id: `audit_${Date.now()}`,
          action: "preview_submission_created",
          entityType: "submission",
          entityId: submission.id,
          actor: "Current admin (local frontend)",
          createdAt: new Date().toISOString(),
        },
        ...(db.auditLog || []),
      ],
    });
  }

  function movePage(pageId, direction) {
    setForm((current) => {
      const index = current.pages.findIndex((p) => p.id === pageId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.pages.length)
        return current;
      const pages = [...current.pages];
      [pages[index], pages[target]] = [pages[target], pages[index]];
      return { ...current, pages };
    });
  }

  function updateForm(patch) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updatePage(patch) {
    setForm((current) => ({
      ...current,
      pages: current.pages.map((page) =>
        page.id === activePageId ? { ...page, ...patch } : page,
      ),
    }));
  }

  function addRule() {
    const sources = form.pages
      .flatMap((p) => p.fields)
      .filter((f) =>
        [
          "text",
          "textarea",
          "email",
          "phone",
          "number",
          "select",
          "radio",
          "checkbox",
          "checkboxes",
          "multiselect",
          "date",
          "time",
          "datetime",
        ].includes(f.type),
      );
    const targets = form.pages
      .flatMap((p) => p.fields)
      .filter(
        (f) =>
          !["heading", "paragraph", "divider", "pagebreak"].includes(f.type),
      );
    if (!sources.length || !targets.length) {
      Swal.fire({
        icon: "info",
        title: "Add more fields",
        text: "Add at least one question field and one target field before creating a rule.",
      });
      return;
    }
    const rule = {
      id: makeId(),
      name: `Rule ${(form.rules || []).length + 1}`,
      enabled: true,
      logic: "AND",
      conditions: [{ fieldKey: sources[0].key, operator: "equals", value: "" }],
      action: "show",
      targetType: "field",
      targetId: targets[targets.length - 1].id,
      hiddenValuePolicy: "exclude",
    };
    setForm((current) => ({
      ...current,
      rules: [...(current.rules || []), rule],
    }));
  }
  function updateRule(ruleId, patch) {
    setForm((current) => ({
      ...current,
      rules: (current.rules || []).map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r,
      ),
    }));
  }
  function updateRuleCondition(ruleId, index, patch) {
    setForm((current) => ({
      ...current,
      rules: (current.rules || []).map((r) =>
        r.id !== ruleId
          ? r
          : {
              ...r,
              conditions: r.conditions.map((c, i) =>
                i === index ? { ...c, ...patch } : c,
              ),
            },
      ),
    }));
  }
  function deleteRule(ruleId) {
    setForm((current) => ({
      ...current,
      rules: (current.rules || []).filter((r) => r.id !== ruleId),
    }));
  }
  const allFields = form.pages.flatMap((p) => p.fields);
  const ruleSourceFields = allFields.filter((f) =>
    [
      "text",
      "textarea",
      "email",
      "phone",
      "number",
      "select",
      "radio",
      "checkbox",
      "checkboxes",
      "multiselect",
      "date",
      "time",
      "datetime",
    ].includes(f.type),
  );
  const ruleTargets = allFields.filter(
    (f) => !["heading", "paragraph", "divider", "pagebreak"].includes(f.type),
  );

  function addField(type, index = null) {
    // A page-break palette item creates a real page in the existing page model.
    if (type === "pagebreak") {
      addPage();
      return;
    }
    const field = buildField(type, FIELD_DEFAULTS);
    setForm((current) => ({
      ...current,
      pages: current.pages.map((page) => {
        if (page.id !== activePageId) return page;
        const fields = [...page.fields];
        if (index === null || index < 0 || index > fields.length)
          fields.push(field);
        else fields.splice(index, 0, field);
        return { ...page, fields };
      }),
    }));
    setSelectedFieldId(field.id);
    setActiveTab("properties");
  }

  function updateField(patch) {
    if (!selectedFieldId) return;
    setForm((current) => ({
      ...current,
      pages: current.pages.map((page) =>
        page.id !== activePageId
          ? page
          : {
              ...page,
              fields: page.fields.map((field) =>
                field.id === selectedFieldId ? { ...field, ...patch } : field,
              ),
            },
      ),
    }));
  }

  function removeField(id) {
    setForm((current) => {
      const removedField = current.pages
        .flatMap((page) => page.fields || [])
        .find((field) => field.id === id);
      if (!removedField) return current;

      const remainingPages = current.pages.map((page) => {
        let fields = (page.fields || []).filter((field) => field.id !== id);
        if (removedField.type === "section") {
          fields = detachFieldsFromDeletedSection(fields, removedField.id);
        }
        return { ...page, fields };
      });

      return {
        ...current,
        pages: remainingPages,
        rules: cleanupRulesForDeletedField(current.rules, removedField),
      };
    });
    if (selectedFieldId === id) setSelectedFieldId(null);
  }

  function duplicateField(field) {
    let duplicatedId = null;
    setForm((current) => {
      const allKeys = new Set(
        current.pages
          .flatMap((page) => page.fields || [])
          .map((item) => item.key)
          .filter(Boolean),
      );
      const baseKey = String(field.key || "field").replace(
        /_copy(?:_\d+)?$/,
        "",
      );
      let nextKey = `${baseKey}_copy`;
      let suffix = 2;
      while (allKeys.has(nextKey)) {
        nextKey = `${baseKey}_copy_${suffix++}`;
      }

      const copy = { ...clone(field), id: makeId(), key: nextKey };
      duplicatedId = copy.id;
      return {
        ...current,
        pages: current.pages.map((page) => {
          if (page.id !== activePageId) return page;
          const index = page.fields.findIndex((item) => item.id === field.id);
          const fields = [...page.fields];
          fields.splice(index + 1, 0, copy);
          return { ...page, fields };
        }),
      };
    });
    if (duplicatedId) setSelectedFieldId(duplicatedId);
  }

  function addPage() {
    const page = makePage(form.pages.length + 1);
    setForm((current) => ({ ...current, pages: [...current.pages, page] }));
    setActivePageId(page.id);
    setSelectedFieldId(null);
    setActiveTab("build");
  }

  function deletePage(pageId) {
    if (form.pages.length <= 1) return;

    const deletedIndex = form.pages.findIndex((page) => page.id === pageId);
    if (deletedIndex < 0) return;

    const nextPages = form.pages.filter((page) => page.id !== pageId);
    const fallbackPage = nextPages[Math.max(0, deletedIndex - 1)] || nextPages[0];

    setForm((current) => {
      const deletedPage = current.pages.find((page) => page.id === pageId);
      const deletedFields = deletedPage?.fields || [];
      return {
        ...current,
        pages: current.pages.filter((page) => page.id !== pageId),
        rules: cleanupRulesForDeletedPage(current.rules, pageId, deletedFields),
      };
    });

    if (activePageId === pageId) {
      setActivePageId(fallbackPage.id);
      setActiveTab("build");
    }
    setSelectedFieldId(null);
  }

  function moveField(dragId, targetId) {
    if (!dragId || !targetId || dragId === targetId) return;
    setForm((current) => ({
      ...current,
      pages: current.pages.map((page) => {
        if (page.id !== activePageId) return page;
        const fields = [...page.fields];
        const from = fields.findIndex((field) => field.id === dragId);
        const to = fields.findIndex((field) => field.id === targetId);
        if (from < 0 || to < 0) return page;
        const [moved] = fields.splice(from, 1);
        fields.splice(to, 0, moved);
        return { ...page, fields };
      }),
    }));
  }

  function exportSchema() {
    const blob = new Blob([JSON.stringify(schema, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(form.title || "form").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function resetDraft() {
    const confirmation = await Swal.fire({
      icon: "warning",
      title: "Clear this draft?",
      text: "This resets the current builder contents. It does not delete a saved form from the database.",
      showCancelButton: true,
      confirmButtonText: "Clear draft",
      cancelButtonText: "Cancel",
    });
    if (!confirmation.isConfirmed) return;
    const page = makePage(1);
    setForm({
      title: "Untitled form",
      description: "",
      category: "General",
      completionMessage: "Thank you. Your response has been submitted.",
      rules: [],
      settings: {
        showProgress: true,
        allowReview: false,
        allowSaveResume: true,
      },
      pages: [page],
    });
    setActivePageId(page.id);
    setSelectedFieldId(null);
  }

  const typeLabel = (type) =>
    FIELD_GROUPS.flatMap((group) => group.fields).find(
      ([value]) => value === type,
    )?.[1] || type;

  return (
    <>
      <div id="main-wrapper">
        <MyHeader />
        <Sidebar />
        <div className="content-body fb-page">
          <div className="container-fluid">
            <div className="fb-topbar">
              <div>
                <div className="fb-breadcrumb">
                  <span>Home</span>
                  <Icon name="arrow-right-s-line" />
                  <span>Forms</span>
                  <Icon name="arrow-right-s-line" />
                  <strong>Form Builder</strong>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 mt-2">
                  <input
                    className="fb-title-input"
                    aria-label="Form title"
                    value={form.title}
                    onChange={(e) => updateForm({ title: e.target.value })}
                  />
                  <span className="fb-draft-pill">
                    <span /> {activeFormId ? "Editing form" : "New draft"}
                  </span>
                  <span className="fb-save-state">
                    {loadingServerForm
                      ? "Loading from server…"
                      : saving
                        ? "Saving to database…"
                        : publishing
                          ? "Publishing…"
                          : savedAt
                            ? "Browser recovery copy updated"
                            : "Unsaved changes"}
                  </span>
                </div>
                <p className="fb-subtitle">
                  {activeFormId
                    ? "Edit the existing form. Save changes as a draft or publish a new version."
                    : "Create and configure a form for your learners and staff."}
                </p>
                {serverFormLoadError && (
                  <div className="alert alert-danger mt-2" role="alert">
                    <strong>Could not load this form.</strong>{" "}
                    {serverFormLoadError}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger ms-2"
                      onClick={() => {
                        setServerFormLoadError("");
                        setServerFormLoaded(false);
                        setLoadAttempt((attempt) => attempt + 1);
                      }}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
              <div className="fb-top-actions">
                <button
                  type="button"
                  className="btn btn-success fb-btn"
                  onClick={() => setShowPreview(true)}
                >
                  <Icon name="eye-line" /> Preview
                </button>
                <button
                  type="button"
                  className="btn btn-info fb-btn"
                  onClick={exportSchema}
                >
                  <Icon name="download-2-line" /> Export schema
                </button>
                <button
                  type="button"
                  className="btn btn-outline-primary fb-btn"
                  onClick={saveDraftToAdminStore}
                  disabled={
                    saving ||
                    publishing ||
                    loadingServerForm ||
                    (Boolean(requestedFormId) &&
                      (String(activeFormId || "") !== String(requestedFormId) ||
                        !serverFormLoaded ||
                        Boolean(serverFormLoadError)))
                  }
                >
                  <Icon name="save-line" />{" "}
                  {saving ? "Saving..." : "Save draft"}
                </button>
                <button
                  type="button"
                  className="btn btn-primary fb-btn"
                  onClick={publishLocalVersion}
                  disabled={
                    saving ||
                    publishing ||
                    loadingServerForm ||
                    (Boolean(requestedFormId) &&
                      (String(activeFormId || "") !== String(requestedFormId) ||
                        !serverFormLoaded ||
                        Boolean(serverFormLoadError)))
                  }
                >
                  <Icon name="rocket-line" />{" "}
                  {publishing ? "Publishing..." : "Validate & publish"}
                </button>
              </div>
            </div>

            <div className="fb-workspace">
              <FieldPalette fieldCount={fieldCount} onAddField={addField} />

              <main
                className={`fb-panel fb-canvas-panel ${activeTab === "properties" ? "fb-show-properties" : ""}`}
              >
                <div className="fb-canvas-toolbar">
                  <div className="fb-tabs">
                    <button
                      type="button"
                      className={activeTab === "build" ? "active" : ""}
                      onClick={() => setActiveTab("build")}
                    >
                      Builder
                    </button>
                    <button
                      type="button"
                      className={activeTab === "properties" ? "active" : ""}
                      onClick={() => setActiveTab("properties")}
                    >
                      Properties
                    </button>
                  </div>
                  <div className="fb-canvas-meta">
                    <span>
                      <Icon name="layout-grid-line" /> {form.pages.length}{" "}
                      {form.pages.length === 1 ? "page" : "pages"}
                    </span>
                    <span>
                      <Icon name="list-check-2" /> {fieldCount} elements
                    </span>
                  </div>
                </div>
                <div className="fb-page-tabs">
                  {form.pages.map((page, index) => (
                    <div
                      key={page.id}
                      className={`fb-page-tab-item ${page.id === activePageId ? "active" : ""}`}
                    >
                      <button
                        type="button"
                        className="fb-page-tab-select"
                        aria-current={
                          page.id === activePageId ? "page" : undefined
                        }
                        onClick={() => {
                          setActivePageId(page.id);
                          setSelectedFieldId(null);
                          setActiveTab("build");
                        }}
                      >
                        <span>{index + 1}</span>
                        {page.title || `Page ${index + 1}`}
                      </button>
                      <button
                        type="button"
                        className="fb-page-tab-delete"
                        title={`Delete ${page.title || `Page ${index + 1}`}`}
                        aria-label={`Delete ${page.title || `Page ${index + 1}`}`}
                        disabled={form.pages.length <= 1}
                        onClick={(event) => {
                          event.stopPropagation();
                          Swal.fire({
                            icon: "warning",
                            title: "Delete this page?",
                            text: `${page.title || `Page ${index + 1}`} and all its fields will be removed from this draft.`,
                            showCancelButton: true,
                            confirmButtonText: "Delete page",
                            cancelButtonText: "Cancel",
                          }).then((result) => {
                            if (result.isConfirmed) deletePage(page.id);
                          });
                        }}
                      >
                        <Icon name="close-line" />
                      </button>
                      <span className="fb-page-order-actions">
                        <button
                          type="button"
                          title="Move page left"
                          disabled={index === 0}
                          onClick={() => movePage(page.id, -1)}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          title="Move page right"
                          disabled={index === form.pages.length - 1}
                          onClick={() => movePage(page.id, 1)}
                        >
                          ›
                        </button>
                      </span>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="fb-add-page"
                    onClick={addPage}
                  >
                    <Icon name="add-line" /> Add page
                  </button>
                </div>
                <div className="fb-canvas-scroll" ref={canvasRef}>
                  <div
                    className="fb-form-paper"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const type = event.dataTransfer.getData(
                        "application/firstaccess-field",
                      );
                      if (type) addField(type);
                    }}
                  >
                    <div className="fb-form-header">
                      <span className="fb-form-kicker">FORM DETAILS</span>
                      <input
                        value={form.title}
                        onChange={(e) => updateForm({ title: e.target.value })}
                        aria-label="Form title on canvas"
                      />
                      <textarea
                        value={form.description}
                        onChange={(e) =>
                          updateForm({ description: e.target.value })
                        }
                        placeholder="Add a description or instructions for people completing this form."
                        rows="2"
                      />
                    </div>
                    <div className="fb-page-heading">
                      <input
                        value={activePage?.title || ""}
                        onChange={(e) => updatePage({ title: e.target.value })}
                        aria-label="Page title"
                      />
                      <input
                        value={activePage?.description || ""}
                        onChange={(e) =>
                          updatePage({ description: e.target.value })
                        }
                        placeholder="Optional page description"
                        aria-label="Page description"
                      />
                    </div>
                    {activePage?.fields.length ? (
                      activePage.fields.map((field, index) => (
                        <div
                          key={field.id}
                          className={`fb-field-card ${selectedFieldId === field.id ? "selected" : ""} ${field.sectionId ? "fb-field-in-section" : ""}`}
                          style={{
                            gridColumn: `span ${Math.min(12, Math.max(1, Number(field.columnSpan) || 12))}`,
                          }}
                          draggable
                          onDragStart={() => setDraggingFieldId(field.id)}
                          onDragEnd={() => setDraggingFieldId(null)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.stopPropagation();
                            moveField(draggingFieldId, field.id);
                            setDraggingFieldId(null);
                          }}
                          onClick={() => {
                            setSelectedFieldId(field.id);
                            setActiveTab("properties");
                          }}
                        >
                          <div className="fb-field-card-top">
                            <span className="fb-field-drag">
                              <Icon name="draggable" /> {index + 1}
                            </span>
                            <span className="fb-field-type">
                              {typeLabel(field.type)}
                            </span>
                            <div className="fb-field-actions">
                              <button
                                type="button"
                                title="Duplicate field"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  duplicateField(field);
                                }}
                              >
                                <Icon name="file-copy-line" />
                              </button>
                              <button
                                type="button"
                                title="Delete field"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeField(field.id);
                                }}
                              >
                                <Icon name="delete-bin-6-line" />
                              </button>
                            </div>
                          </div>
                          {field.type !== "heading" &&
                            field.type !== "paragraph" &&
                            field.type !== "divider" &&
                            field.type !== "checkbox" && (
                              <label className="fb-field-label">
                                {field.label}
                                {field.required && <b> *</b>}
                              </label>
                            )}
                          <FieldPreview field={field} />
                          {field.helpText && (
                            <small className="fb-field-help">
                              {field.helpText}
                            </small>
                          )}
                        </div>
                      ))
                    ) : (
                      <div
                        className="fb-empty-canvas"
                        onClick={() => setActiveTab("build")}
                      >
                        <span>
                          <Icon name="cursor-line" />
                        </span>
                        <h5>Start building your form</h5>
                        <p>
                          Choose a form element from the left panel or drag it
                          onto this canvas.
                        </p>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            addField("text");
                          }}
                        >
                          {" "}
                          <Icon name="add-line" /> Add your first field
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      className="fb-canvas-add"
                      onClick={() => addField("text")}
                    >
                      <Icon name="add-circle-line" /> Add element
                    </button>
                    <div className="fb-canvas-footer">
                      <span>
                        Page{" "}
                        {form.pages.findIndex(
                          (page) => page.id === activePageId,
                        ) + 1}{" "}
                        of {form.pages.length}
                      </span>
                      <div>
                        <button
                          type="button"
                          disabled={
                            form.pages.findIndex(
                              (page) => page.id === activePageId,
                            ) === 0
                          }
                          onClick={() => {
                            const i = form.pages.findIndex(
                              (page) => page.id === activePageId,
                            );
                            setActivePageId(form.pages[i - 1].id);
                          }}
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={
                            form.pages.findIndex(
                              (page) => page.id === activePageId,
                            ) ===
                            form.pages.length - 1
                          }
                          onClick={() => {
                            const i = form.pages.findIndex(
                              (page) => page.id === activePageId,
                            );
                            setActivePageId(form.pages[i + 1].id);
                          }}
                        >
                          Next <Icon name="arrow-right-line" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="fb-canvas-bottom">
                  <span>
                    <Icon name="shield-check-line" /> Changes are saved
                    automatically in this browser
                  </span>
                  <button
                    type="button"
                    onClick={() => deletePage(activePageId)}
                    disabled={form.pages.length === 1}
                  >
                    <Icon name="delete-bin-line" /> Delete page
                  </button>
                </div>

                {activeTab === "properties" && (
                  <section
                    className="fb-properties-editor"
                    ref={propertiesEditorRef}
                  >
                    <div className="fb-editor-heading">
                      <div>
                        <span className="fb-form-kicker">CONFIGURATION</span>
                        <h3>
                          {selectedField
                            ? "Field properties"
                            : "Form properties"}
                        </h3>
                        <p>
                          {selectedField
                            ? "Edit the selected element. Changes are reflected on the canvas immediately."
                            : "Set up the form details and default respondent experience."}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="fb-editor-back"
                        onClick={() => setActiveTab("build")}
                      >
                        <Icon name="arrow-left-line" /> Back to builder
                      </button>
                    </div>

                    {selectedField ? (
                      <div className="fb-editor-grid">
                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="text" /> Basic settings
                          </h4>
                          <div className="fb-property">
                            <label>
                              {selectedField.type === "paragraph"
                                ? "Content"
                                : "Field label"}
                            </label>
                            <input
                              className="form-control"
                              value={selectedField.label || ""}
                              onChange={(e) =>
                                updateField({ label: e.target.value })
                              }
                            />
                          </div>
                          <div className="fb-property">
                            <label>Field key</label>
                            <input
                              className="form-control"
                              value={selectedField.key || ""}
                              onChange={(e) =>
                                updateField({
                                  key: e.target.value.replace(
                                    /[^a-zA-Z0-9_]/g,
                                    "_",
                                  ),
                                })
                              }
                            />
                            <small>
                              Stable identifier used when saving and retrieving
                              responses.
                            </small>
                          </div>
                          <div className="fb-property fb-field-layout-setting">
                            <label
                              htmlFor={`field-column-span-${selectedField.id}`}
                            >
                              Field width (12-column grid)
                            </label>
                            <select
                              id={`field-column-span-${selectedField.id}`}
                              className="form-control"
                              value={Math.min(
                                12,
                                Math.max(
                                  1,
                                  Number(selectedField.columnSpan) || 12,
                                ),
                              )}
                              onChange={(e) =>
                                updateField({
                                  columnSpan: Number(e.target.value),
                                })
                              }
                            >
                              {[12, 9, 8, 6, 4, 3, 2, 1].map((columns) => (
                                <option key={columns} value={columns}>
                                  {columns} columns —{" "}
                                  {Math.round((columns / 12) * 100)}% width
                                </option>
                              ))}
                            </select>
                            <small>
                              Controls how much horizontal space this field
                              occupies on the form canvas.
                            </small>
                          </div>
                          {[
                            "text",
                            "textarea",
                            "email",
                            "phone",
                            "number",
                            "select",
                          ].includes(selectedField.type) && (
                            <div className="fb-property">
                              <label>Placeholder</label>
                              <input
                                className="form-control"
                                value={selectedField.placeholder || ""}
                                onChange={(e) =>
                                  updateField({ placeholder: e.target.value })
                                }
                              />
                            </div>
                          )}
                          {![
                            "heading",
                            "paragraph",
                            "divider",
                            "checkbox",
                          ].includes(selectedField.type) && (
                            <div className="fb-property">
                              <label>Help text</label>
                              <textarea
                                className="form-control"
                                rows="3"
                                value={selectedField.helpText || ""}
                                onChange={(e) =>
                                  updateField({ helpText: e.target.value })
                                }
                                placeholder="Explain what the respondent should enter."
                              />
                            </div>
                          )}
                        </div>

                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="shield-check-line" /> Defaults &
                            validation
                          </h4>
                          {![
                            "heading",
                            "paragraph",
                            "divider",
                            "section",
                            "pagebreak",
                          ].includes(selectedField.type) && (
                            <div className="fb-property">
                              <label>Default value</label>
                              <input
                                className="form-control"
                                value={selectedField.defaultValue ?? ""}
                                onChange={(e) =>
                                  updateField({ defaultValue: e.target.value })
                                }
                              />
                            </div>
                          )}
                          {[
                            "text",
                            "textarea",
                            "email",
                            "phone",
                            "number",
                          ].includes(selectedField.type) && (
                            <div className="fb-validation-grid">
                              <div className="fb-property">
                                <label>Minimum length / value</label>
                                <input
                                  type="number"
                                  className="form-control"
                                  value={selectedField.min ?? ""}
                                  onChange={(e) =>
                                    updateField({
                                      min:
                                        e.target.value === ""
                                          ? ""
                                          : Number(e.target.value),
                                    })
                                  }
                                />
                              </div>
                              <div className="fb-property">
                                <label>Maximum length / value</label>
                                <input
                                  type="number"
                                  className="form-control"
                                  value={selectedField.max ?? ""}
                                  onChange={(e) =>
                                    updateField({
                                      max:
                                        e.target.value === ""
                                          ? ""
                                          : Number(e.target.value),
                                    })
                                  }
                                />
                              </div>
                            </div>
                          )}
                          {["file", "image", "pdf"].includes(
                            selectedField.type,
                          ) && (
                            <>
                              <div className="fb-property">
                                <label>Maximum file size (MB)</label>
                                <input
                                  type="number"
                                  min="1"
                                  className="form-control"
                                  value={selectedField.maxFileSizeMb ?? 10}
                                  onChange={(e) =>
                                    updateField({
                                      maxFileSizeMb: Math.max(
                                        1,
                                        Number(e.target.value),
                                      ),
                                    })
                                  }
                                />
                              </div>
                              <div className="fb-property">
                                <label>
                                  Allowed extensions (comma-separated)
                                </label>
                                <input
                                  className="form-control"
                                  value={(
                                    selectedField.allowedTypes || []
                                  ).join(", ")}
                                  onChange={(e) =>
                                    updateField({
                                      allowedTypes: e.target.value
                                        .split(",")
                                        .map((v) => v.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                />
                              </div>
                              <small>
                                Laravel must enforce MIME type, extension, size
                                and private-file access.
                              </small>
                            </>
                          )}
                          {selectedField.type === "repeatable" && (
                            <div className="fb-validation-grid">
                              <div className="fb-property">
                                <label>Minimum items</label>
                                <input
                                  type="number"
                                  min="0"
                                  className="form-control"
                                  value={selectedField.minItems ?? 1}
                                  onChange={(e) =>
                                    updateField({
                                      minItems: Math.max(
                                        0,
                                        Number(e.target.value),
                                      ),
                                    })
                                  }
                                />
                              </div>
                              <div className="fb-property">
                                <label>Maximum items</label>
                                <input
                                  type="number"
                                  min="1"
                                  className="form-control"
                                  value={selectedField.maxItems ?? 5}
                                  onChange={(e) =>
                                    updateField({
                                      maxItems: Math.max(
                                        1,
                                        Number(e.target.value),
                                      ),
                                    })
                                  }
                                />
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="sliders-2-line" /> Validation & options
                          </h4>
                          {!["heading", "paragraph", "divider"].includes(
                            selectedField.type,
                          ) && (
                            <div className="fb-editor-toggle">
                              <div>
                                <strong>Required field</strong>
                                <small>
                                  Require an answer before continuing.
                                </small>
                              </div>
                              <label className="fb-switch">
                                <input
                                  type="checkbox"
                                  checked={!!selectedField.required}
                                  onChange={(e) =>
                                    updateField({ required: e.target.checked })
                                  }
                                />
                                <span />
                              </label>
                            </div>
                          )}
                          {["select", "radio", "checkboxes", "multiselect"].includes(
                            selectedField.type,
                          ) && (
                            <div className="fb-property">
                              <label>Answer options</label>
                              <div className="fb-options-list">
                                {(selectedField.options || []).map(
                                  (option, index) => (
                                    <div
                                      key={`${selectedField.id}-option-${index}`}
                                    >
                                      <input
                                        className="form-control"
                                        value={
                                          option && typeof option === "object"
                                            ? option.label ?? option.value ?? ""
                                            : option
                                        }
                                        onChange={(e) =>
                                          updateField({
                                            options: selectedField.options.map(
                                              (item, i) =>
                                                i === index
                                                  ? item && typeof item === "object"
                                                    ? { ...item, label: e.target.value }
                                                    : e.target.value
                                                  : item,
                                            ),
                                          })
                                        }
                                      />
                                      <button
                                        type="button"
                                        aria-label={`Remove option ${index + 1}`}
                                        onClick={() =>
                                          updateField({
                                            options:
                                              selectedField.options.filter(
                                                (_, i) => i !== index,
                                              ),
                                          })
                                        }
                                      >
                                        <Icon name="close-line" />
                                      </button>
                                    </div>
                                  ),
                                )}
                              </div>
                              <button
                                type="button"
                                className="fb-text-action mt-2"
                                onClick={() =>
                                  updateField({
                                    options: [
                                      ...(selectedField.options || []),
                                      `Option ${(selectedField.options || []).length + 1}`,
                                    ],
                                  })
                                }
                              >
                                <Icon name="add-line" /> Add option
                              </button>
                            </div>
                          )}
                          <div className="fb-editor-note">
                            <Icon name="information-line" />
                            <span>
                              More advanced validation rules and conditional
                              logic will be added as part of the form schema and
                              Laravel integration.
                            </span>
                          </div>
                        </div>

                        <AdvancedFieldSettings
                          field={selectedField}
                          allFields={allFields}
                          onChange={updateField}
                        />
                        <div className="fb-editor-footer">
                          <button
                            type="button"
                            className="fb-danger-action"
                            onClick={() => removeField(selectedField.id)}
                          >
                            <Icon name="delete-bin-6-line" /> Delete this field
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary fb-btn"
                            onClick={() => setActiveTab("build")}
                          >
                            Done <Icon name="check-line" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="fb-editor-grid">
                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="file-text-line" /> General information
                          </h4>
                          <div className="fb-property">
                            <label>Form title</label>
                            <input
                              className="form-control"
                              value={form.title}
                              onChange={(e) =>
                                updateForm({ title: e.target.value })
                              }
                            />
                          </div>
                          <div className="fb-property">
                            <label>Description</label>
                            <textarea
                              className="form-control"
                              rows="4"
                              value={form.description}
                              onChange={(e) =>
                                updateForm({ description: e.target.value })
                              }
                            />
                          </div>
                          <div className="fb-property">
                            <label>Category</label>
                            <select
                              className="form-control"
                              value={form.category}
                              onChange={(e) =>
                                updateForm({ category: e.target.value })
                              }
                            >
                              <option>General</option>
                              <option>Onboarding</option>
                              <option>Training</option>
                              <option>Assessment</option>
                              <option>HR</option>
                              <option>Compliance</option>
                            </select>
                          </div>
                        </div>
                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="settings-4-line" /> Form behaviour
                          </h4>
                          {[
                            [
                              "showProgress",
                              "Show progress indicator",
                              "Display page progress to respondents.",
                            ],
                            [
                              "allowReview",
                              "Enable review step",
                              "Let respondents review answers before submission.",
                            ],
                            [
                              "allowSaveResume",
                              "Allow save and resume",
                              "Enable secure draft continuation when backend support is ready.",
                            ],
                          ].map(([key, label, hint]) => (
                            <div className="fb-editor-toggle" key={key}>
                              <div>
                                <strong>{label}</strong>
                                <small>{hint}</small>
                              </div>
                              <label className="fb-switch">
                                <input
                                  type="checkbox"
                                  checked={!!form.settings?.[key]}
                                  onChange={(e) =>
                                    updateForm({
                                      settings: {
                                        ...(form.settings || {}),
                                        [key]: e.target.checked,
                                      },
                                    })
                                  }
                                />
                                <span />
                              </label>
                            </div>
                          ))}
                        </div>
                        <div className="fb-editor-section">
                          <h4>
                            <Icon name="check-double-line" /> Submission
                            experience
                          </h4>
                          <div className="fb-property">
                            <label>Completion message</label>
                            <textarea
                              className="form-control"
                              rows="4"
                              value={form.completionMessage}
                              onChange={(e) =>
                                updateForm({
                                  completionMessage: e.target.value,
                                })
                              }
                            />
                            <small>
                              Shown to respondents after a successful
                              submission.
                            </small>
                          </div>
                          <div className="fb-editor-note">
                            <Icon name="information-line" />
                            <span>
                              Select a field on the canvas to configure its
                              label, key, placeholder, options and required
                              state.
                            </span>
                          </div>
                          <button
                            type="button"
                            className="fb-text-action mt-3"
                            onClick={resetDraft}
                          >
                            <Icon name="refresh-line" /> Reset local draft
                          </button>
                        </div>
                      </div>
                    )}

                    {schemaErrors.length > 0 && (
                      <div className="fb-schema-errors" role="alert">
                        <strong>
                          Schema validation: {schemaErrors.length} issue(s)
                        </strong>
                        <ul>
                          {schemaErrors.map((error, index) => (
                            <li key={`${error.code}-${index}`}>
                              {error.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <ConditionalLogicBuilder
                      rules={form.rules || []}
                      pages={form.pages}
                      sourceFields={ruleSourceFields}
                      targets={ruleTargets}
                      onAddRule={addRule}
                      onUpdateRule={updateRule}
                      onUpdateCondition={updateRuleCondition}
                      onDeleteRule={deleteRule}
                    />
                  </section>
                )}
              </main>

              <aside className="fb-panel fb-properties">
                <button
                  type="button"
                  className="fb-panel-heading fb-properties-open"
                  onClick={() => {
                    setActiveTab("properties");
                  }}
                  title="Open the full properties editor"
                >
                  <span>
                    <h5>
                      {selectedField ? "Field settings" : "Form settings"}
                    </h5>
                    <p>
                      {selectedField
                        ? "Configure the selected element"
                        : "Configure your form"}
                    </p>
                  </span>
                  <span className="fb-properties-open-action">
                    Open editor <Icon name="arrow-right-line" />
                  </span>
                </button>
                {selectedField ? (
                  <div className="fb-properties-body">
                    <div className="fb-property-type">
                      <span>
                        <Icon name="input-field" />
                      </span>
                      <div>
                        <strong>{typeLabel(selectedField.type)}</strong>
                        <small>Field configuration</small>
                      </div>
                    </div>
                    {!["divider"].includes(selectedField.type) && (
                      <div className="fb-property">
                        <label>
                          {selectedField.type === "paragraph"
                            ? "Content"
                            : "Field label"}
                        </label>
                        <input
                          className="form-control"
                          value={selectedField.label}
                          onChange={(e) =>
                            updateField({ label: e.target.value })
                          }
                        />
                      </div>
                    )}
                    <div className="fb-property">
                      <label>Field key</label>
                      <input
                        className="form-control"
                        value={selectedField.key}
                        onChange={(e) =>
                          updateField({
                            key: e.target.value.replace(/[^a-zA-Z0-9_]/g, "_"),
                          })
                        }
                      />
                      <small>
                        Unique identifier used by the API. Keep it stable after
                        publishing.
                      </small>
                    </div>
                    {[
                      "text",
                      "textarea",
                      "email",
                      "phone",
                      "number",
                      "select",
                    ].includes(selectedField.type) && (
                      <div className="fb-property">
                        <label>Placeholder</label>
                        <input
                          className="form-control"
                          value={selectedField.placeholder || ""}
                          onChange={(e) =>
                            updateField({ placeholder: e.target.value })
                          }
                        />
                      </div>
                    )}
                    {!["heading", "paragraph", "divider", "checkbox"].includes(
                      selectedField.type,
                    ) && (
                      <div className="fb-property">
                        <label>
                          Help text <small>(optional)</small>
                        </label>
                        <textarea
                          className="form-control"
                          rows="2"
                          value={selectedField.helpText || ""}
                          onChange={(e) =>
                            updateField({ helpText: e.target.value })
                          }
                          placeholder="Add guidance for the respondent"
                        />
                      </div>
                    )}
                    {["select", "radio", "checkboxes"].includes(
                      selectedField.type,
                    ) && (
                      <div className="fb-property">
                        <label>Options</label>
                        <div className="fb-options-list">
                          {(selectedField.options || []).map(
                            (option, index) => (
                              <div key={index}>
                                <input
                                  className="form-control"
                                  value={option}
                                  onChange={(e) =>
                                    updateField({
                                      options: selectedField.options.map(
                                        (item, i) =>
                                          i === index ? e.target.value : item,
                                      ),
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateField({
                                      options: selectedField.options.filter(
                                        (_, i) => i !== index,
                                      ),
                                    })
                                  }
                                >
                                  <Icon name="close-line" />
                                </button>
                              </div>
                            ),
                          )}
                        </div>
                        <button
                          type="button"
                          className="fb-text-action"
                          onClick={() =>
                            updateField({
                              options: [
                                ...(selectedField.options || []),
                                `Option ${(selectedField.options || []).length + 1}`,
                              ],
                            })
                          }
                        >
                          <Icon name="add-line" /> Add option
                        </button>
                      </div>
                    )}
                    {!["heading", "paragraph", "divider"].includes(
                      selectedField.type,
                    ) && (
                      <div className="fb-toggle-row">
                        <div>
                          <strong>Required field</strong>
                          <small>Respondents must answer this field.</small>
                        </div>
                        <label className="fb-switch">
                          <input
                            type="checkbox"
                            checked={!!selectedField.required}
                            onChange={(e) =>
                              updateField({ required: e.target.checked })
                            }
                          />
                          <span />
                        </label>
                      </div>
                    )}
                    <div className="fb-property-divider" />
                    <button
                      type="button"
                      className="fb-danger-action"
                      onClick={() => removeField(selectedField.id)}
                    >
                      <Icon name="delete-bin-6-line" /> Delete field
                    </button>
                  </div>
                ) : (
                  <div className="fb-properties-body">
                    <div className="fb-property">
                      <label>Form title</label>
                      <input
                        className="form-control"
                        value={form.title}
                        onChange={(e) => updateForm({ title: e.target.value })}
                      />
                    </div>
                    <div className="fb-property">
                      <label>Description</label>
                      <textarea
                        className="form-control"
                        rows="3"
                        value={form.description}
                        onChange={(e) =>
                          updateForm({ description: e.target.value })
                        }
                      />
                    </div>
                    <div className="fb-property">
                      <label>Category</label>
                      <select
                        className="form-control"
                        value={form.category}
                        onChange={(e) =>
                          updateForm({ category: e.target.value })
                        }
                      >
                        <option>General</option>
                        <option>Onboarding</option>
                        <option>Training</option>
                        <option>Assessment</option>
                        <option>HR</option>
                        <option>Compliance</option>
                      </select>
                    </div>
                    <div className="fb-property">
                      <label>Completion message</label>
                      <textarea
                        className="form-control"
                        rows="3"
                        value={form.completionMessage}
                        onChange={(e) =>
                          updateForm({ completionMessage: e.target.value })
                        }
                      />
                    </div>
                    <div className="fb-info-card">
                      <Icon name="information-line" />
                      <p>
                        Choose an element on the canvas to edit its label,
                        validation, options and other field settings.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="fb-text-action mt-3"
                      onClick={resetDraft}
                    >
                      <Icon name="refresh-line" /> Reset local draft
                    </button>
                  </div>
                )}
              </aside>
            </div>
          </div>
        </div>
      </div>

      <FormPreviewModal
        open={showPreview}
        onClose={() => setShowPreview(false)}
        form={form}
        activePage={activePage}
        onSubmit={handlePreviewSubmit}
      />
    </>
  );
}
