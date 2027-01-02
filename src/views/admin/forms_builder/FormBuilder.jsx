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
import { mergeFormVersions } from "../../../components/form_builder_components/utils/formConflictResolution";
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

function getFormSnapshotForInitialBaseline(value) {
  return JSON.stringify(value);
}

function hydrateServerFormRecord(record) {
  const schema = getEditableFormVersion(record)?.schema;
  if (!schema) return null;
  const loaded = fromApiSchema(schema);
  return {
    ...loaded,
    title: record.title || loaded.title,
    description: record.description ?? loaded.description ?? "",
    category: record.category || loaded.category || "General",
  };
}

function formatConflictValue(value) {
  if (value === undefined) return "(removed)";
  if (value === null || value === "") return "(empty)";
  if (typeof value === "object") {
    const serialized = JSON.stringify(value);
    return serialized.length > 180 ? `${serialized.slice(0, 177)}…` : serialized;
  }
  const text = String(value);
  return text.length > 180 ? `${text.slice(0, 177)}…` : text;
}

// Preserve submitted option values when visible labels are edited.
function renameChoiceOption(option, nextLabel) {
  if (option && typeof option === "object") {
    const stableValue = option.value ?? option.label ?? "";
    return { ...option, value: String(stableValue), label: nextLabel };
  }
  return { label: nextLabel, value: String(option ?? "") };
}

function createEmptyForm() {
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

  // Build the initial form exactly once so the clean baseline uses the same
  // generated page/field identities as the visible canvas. Creating two
  // independent empty forms here makes a pristine new form look dirty.
  const initialStateRef = useRef(null);
  if (!initialStateRef.current) {
    let initialForm = null;
    let recoveredNewForm = false;
    const requestedId =
      routeFormId || new URLSearchParams(window.location.search).get("form");
    try {
      if (requestedId) {
        const existingRecord = readAdminStore().forms.find(
          (item) => String(item.id) === String(requestedId),
        );
        if (existingRecord?.schema) {
          initialForm = {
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
      // A new-form route must always start clean. The single legacy recovery
      // key is shared by all forms, so restoring it here can leak the previous
      // form's title, fields, rules and settings into a new form.
    } catch (error) {
      console.warn("Unable to restore form builder draft", error);
    }
    try {
      if (!requestedId) {
        const recovery = JSON.parse(
          localStorage.getItem(`${STORAGE_KEY}:new`) || "null",
        );
        if (recovery?.identity === "new" && recovery.form) {
          initialForm = recovery.form;
          recoveredNewForm = true;
        }
      }
    } catch (error) {
      console.warn("Unable to restore new-form recovery copy", error);
    }
    if (!initialForm) initialForm = createEmptyForm();
    initialStateRef.current = {
      form: initialForm,
      baseline: requestedId
        ? null
        : recoveredNewForm
          ? getFormSnapshotForInitialBaseline(createEmptyForm())
          : getFormSnapshotForInitialBaseline(initialForm),
    };
  }

  const [form, setForm] = useState(initialStateRef.current.form);
  const [activePageId, setActivePageId] = useState(form.pages[0]?.id);
  const [selectedFieldId, setSelectedFieldId] = useState(null);
  const [activeTab, setActiveTab] = useState("build");
  const [showPreview, setShowPreview] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState("idle");
  const [autoSaveRetryToken, setAutoSaveRetryToken] = useState(0);
  const [versionConflict, setVersionConflict] = useState(null);
  const [conflictResolutions, setConflictResolutions] = useState({});
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [loadingServerForm, setLoadingServerForm] = useState(false);
  const [serverFormLoaded, setServerFormLoaded] = useState(false);
  const [serverFormLoadError, setServerFormLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [draggingFieldId, setDraggingFieldId] = useState(null);
  const canvasRef = useRef(null);
  const propertiesEditorRef = useRef(null);
  const currentFormRef = useRef(form);
  currentFormRef.current = form;
  // Incremented whenever navigation moves to a different form. Async work from
  // an older form may finish, but must not mutate the newly opened form state.
  const formSessionRef = useRef(0);
  const allowHistoryMutationRef = useRef(false);
  // Synchronous locks prevent duplicate requests before React has rendered the
  // disabled button state. Save and publish share one lock to avoid races.
  const persistenceOperationRef = useRef(null);

  const previousRequestedFormId = useRef(requestedFormId);
  const baselineFormRef = useRef(initialStateRef.current.baseline);
  const recoveryIdentityRef = useRef(requestedFormId || "new");
  // When a new form is first persisted, the URL gains its server ID. Treat
  // that identity adoption as the same editing session, not as navigation to
  // another form (which would otherwise clear the in-flight form state).
  const pendingCreatedFormIdRef = useRef(null);
  const skipCreatedFormLoadRef = useRef(null);

  const getRecoveryKey = (identity) => `${STORAGE_KEY}:${identity || "new"}`;
  const getFormSnapshot = (value) => JSON.stringify(value);

  useEffect(() => {
    const previousId = previousRequestedFormId.current;
    const nextId = requestedFormId || undefined;

    // React Router can keep this component mounted while the URL changes.
    // Reset all form-specific state when moving between form identities so a
    // previous form can never remain visible while the next one is loading.
    if (String(previousId || "") !== String(nextId || "")) {
      previousRequestedFormId.current = nextId;

      const createdId = pendingCreatedFormIdRef.current;
      const isNewFormIdentityAdoption =
        !previousId && nextId && String(createdId || "") === String(nextId);

      if (isNewFormIdentityAdoption) {
        // The current canvas is the form that was just created. Keep it intact;
        // the save/publish operation will finish and establish its baseline.
        pendingCreatedFormIdRef.current = null;
        skipCreatedFormLoadRef.current = String(nextId);
        recoveryIdentityRef.current = String(nextId);
        setActiveFormId(nextId);
        return;
      }

      formSessionRef.current += 1;
      const nextForm = createEmptyForm();
      setForm(nextForm);
      baselineFormRef.current = nextId
        ? null
        : getFormSnapshot(nextForm);
      recoveryIdentityRef.current = nextId || "new";
      setActivePageId(null);
      setSelectedFieldId(null);
      setActiveTab("build");
      setShowPreview(false);
      setSavedAt(null);
      setAutoSaveStatus("idle");
      setVersionConflict(null);
      setConflictResolutions({});
      setSaving(false);
      setPublishing(false);
      setDraggingFieldId(null);
      setServerFormLoadError("");
      setServerFormLoaded(!nextId);
      setLoadingServerForm(Boolean(nextId));
      setLoadAttempt(0);
    }

    setActiveFormId(nextId);
  }, [requestedFormId]);

  useEffect(() => {
    if (
      !serverFormLoaded ||
      serverFormLoadError ||
      String(activeFormId || "") !== String(requestedFormId || "")
    )
      return;

    try {
      const identity = String(requestedFormId || "new");
      const snapshot = {
        identity,
        form,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(getRecoveryKey(identity), JSON.stringify(snapshot));
      setSavedAt(new Date(snapshot.updatedAt));
    } catch (error) {
      console.warn("Unable to save form builder recovery copy", error);
    }
  }, [
    form,
    serverFormLoaded,
    serverFormLoadError,
    activeFormId,
    requestedFormId,
  ]);

  // Debounced autosave applies only to an existing server-backed form. New
  // forms remain local recovery drafts until the user explicitly creates them.
  // A failed autosave is not retried in a tight loop; the user can retry it.
  useEffect(() => {
    if (
      !activeFormId ||
      !serverFormLoaded ||
      serverFormLoadError ||
      String(activeFormId) !== String(requestedFormId || activeFormId) ||
      !baselineFormRef.current ||
      versionConflict ||
      getFormSnapshot(form) === baselineFormRef.current
    ) {
      if (serverFormLoaded && !serverFormLoadError && autoSaveStatus !== "saving") {
        setAutoSaveStatus("idle");
      }
      return undefined;
    }

    let retryTimer;
    const saveTimer = window.setTimeout(async () => {
      if (persistenceOperationRef.current) {
        retryTimer = window.setTimeout(
          () => setAutoSaveRetryToken((token) => token + 1),
          1000,
        );
        return;
      }

      const saveSession = formSessionRef.current;
      const submittedFormSnapshot = getFormSnapshot(currentFormRef.current);
      const submittedForm = JSON.parse(submittedFormSnapshot);
      const submittedApiSchema = toApiSchema(submittedForm);
      const submittedMetadata = {
        title: submittedForm.title?.trim() || "Untitled form",
        description: submittedForm.description || "",
        category: submittedForm.category || "General",
      };
      const formId = activeFormId;

      persistenceOperationRef.current = "autosave";
      setAutoSaveStatus("saving");

      try {
        await assertServerVersionUnchanged(formId);
        await saveFormDraft(formId, submittedApiSchema);
        await updateFormRequest(formId, submittedMetadata);
        const refreshedRecord = await getForm(formId);
        const persistedSchema = getPersistedEditableSchema(refreshedRecord);

        if (!persistedSchema || !persistedValueMatches(persistedSchema, submittedApiSchema)) {
          throw new Error(
            "The autosave request was accepted, but the saved schema could not be verified. Your browser recovery copy is still available.",
          );
        }

        if (formSessionRef.current !== saveSession) return;
        baselineFormRef.current = submittedFormSnapshot;

        if (getFormSnapshot(currentFormRef.current) === submittedFormSnapshot) {
          try {
            localStorage.removeItem(getRecoveryKey(formId));
            localStorage.removeItem(getRecoveryKey("new"));
          } catch (storageError) {
            console.warn("Unable to clear autosaved recovery copy", storageError);
          }
          setAutoSaveStatus("saved");
        } else {
          // Newer edits remain dirty and will be picked up by the next debounce.
          setAutoSaveStatus("idle");
        }
      } catch (error) {
        if (formSessionRef.current === saveSession) {
          console.error("Form autosave failed:", error);
          setAutoSaveStatus("error");
        }
      } finally {
        if (persistenceOperationRef.current === "autosave") {
          persistenceOperationRef.current = null;
        }
      }
    }, 1800);

    return () => {
      window.clearTimeout(saveTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [
    form,
    activeFormId,
    requestedFormId,
    serverFormLoaded,
    serverFormLoadError,
    autoSaveRetryToken,
    versionConflict,
  ]);

  // Warn before leaving when the current form differs from its last
  // authoritative server baseline. Recovery copies remain available either way.
  useEffect(() => {
    if (!serverFormLoaded || serverFormLoadError) return undefined;
    const baseline = baselineFormRef.current;
    if (!baseline) return undefined;
    const isDirty = getFormSnapshot(form) !== baseline;
    if (!isDirty) return undefined;

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [form, serverFormLoaded, serverFormLoadError]);

  // Guard both declarative links and history-based navigation. The history
  // wrappers cover React Router navigate()/navigate(-1) calls that do not
  // originate from an anchor. A capture-phase popstate guard prevents the
  // router from observing a cancelled browser Back/Forward transition.
  useEffect(() => {
    if (!serverFormLoaded || serverFormLoadError) return undefined;

    const hasUnsavedChanges = () =>
      Boolean(baselineFormRef.current) &&
      getFormSnapshot(currentFormRef.current) !== baselineFormRef.current;
    const askToLeave = () => !hasUnsavedChanges() || window.confirm(
      "You have unsaved form changes. Leave this page? A browser recovery copy has been kept, but your latest changes have not been saved to the database."
    );

    const handleDocumentClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target?.closest?.("a[href]");
      if (!anchor || anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target.toLowerCase() !== "_self") return;
      if (anchor.hasAttribute("data-fb-allow-unsaved-navigation")) return;
      let destination;
      try { destination = new URL(anchor.href, window.location.href); } catch (_) { return; }
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      if (!askToLeave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const history = window.history;
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    const guardedHistoryCall = (original) => function (...args) {
      const target = args[2];
      let changesLocation = false;
      if (target != null) {
        try {
          const next = new URL(String(target), window.location.href);
          changesLocation = next.origin === window.location.origin && next.href !== window.location.href;
        } catch (_) { changesLocation = false; }
      }
      if (!allowHistoryMutationRef.current && changesLocation && !askToLeave()) return;
      return original.apply(this, args);
    };
    history.pushState = guardedHistoryCall(originalPushState);
    history.replaceState = guardedHistoryCall(originalReplaceState);

    let restoringCancelledPop = false;
    const handlePopState = (event) => {
      if (restoringCancelledPop) {
        restoringCancelledPop = false;
        return;
      }
      if (!hasUnsavedChanges()) return;
      if (askToLeave()) return;
      // Stop React Router's bubble-phase listener from committing the route.
      // The compensating forward transition must not prompt a second time.
      event.stopImmediatePropagation();
      restoringCancelledPop = true;
      history.go(1);
    };

    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", handlePopState, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", handlePopState, true);
      if (history.pushState !== originalPushState) history.pushState = originalPushState;
      if (history.replaceState !== originalReplaceState) history.replaceState = originalReplaceState;
    };
  }, [serverFormLoaded, serverFormLoadError]);

  // Load the form identified by the current URL. Do not use activeFormId here:
  // it is synchronized by the reset effect and can still contain the previous
  // route's ID during the first render after navigation.
  useEffect(() => {
    let cancelled = false;
    const formIdForRequest = requestedFormId || undefined;

    async function loadServerForm() {
      // A newly created form is already present in the canvas. Its first save
      // must not trigger a second load that races with the save operation.
      if (
        formIdForRequest &&
        String(skipCreatedFormLoadRef.current || "") === String(formIdForRequest)
      ) {
        skipCreatedFormLoadRef.current = null;
        setLoadingServerForm(false);
        setServerFormLoaded(true);
        return;
      }

      setServerFormLoadError("");
      setServerFormLoaded(false);

      if (!formIdForRequest) {
        setLoadingServerForm(false);
        setServerFormLoaded(true);
        return;
      }

      setLoadingServerForm(true);
      try {
        const record = await getForm(formIdForRequest);
        if (cancelled) return;

        // The builder edits the newest draft when one exists. Otherwise it
        // starts from the current published version without mutating history.
        const editableVersion = getEditableFormVersion(record);
        const schemaToLoad = editableVersion?.schema;
        setVersionConflict(null);

        if (schemaToLoad) {
          // The form resource is authoritative for display metadata; the selected version supplies the editable schema.
          const hydrated = hydrateServerFormRecord(record);
          baselineFormRef.current = getFormSnapshot(hydrated);
          let formToUse = hydrated;
          try {
            const recovery = JSON.parse(
              localStorage.getItem(getRecoveryKey(formIdForRequest)) || "null",
            );
            if (
              String(recovery?.identity || "") === String(formIdForRequest) &&
              recovery.form &&
              getFormSnapshot(recovery.form) !== baselineFormRef.current
            ) {
              const choice = await Swal.fire({
                icon: "question",
                title: "Recover unsaved changes?",
                text: "A browser recovery copy exists for this form and differs from the latest server version.",
                showCancelButton: true,
                confirmButtonText: "Recover changes",
                cancelButtonText: "Use server version",
              });
              if (cancelled) return;
              if (choice.isConfirmed) formToUse = recovery.form;
              else localStorage.removeItem(getRecoveryKey(formIdForRequest));
            }
          } catch (recoveryError) {
            console.warn("Unable to inspect form recovery copy", recoveryError);
          }
          if (cancelled) return;
          setForm(formToUse);
          setActivePageId(formToUse.pages[0]?.id);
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
  }, [requestedFormId, loadAttempt]);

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
  const conflictMerge = useMemo(() => {
    if (!versionConflict?.baseForm || !versionConflict?.localForm || !versionConflict?.remoteForm) {
      return null;
    }
    return mergeFormVersions(
      versionConflict.baseForm,
      versionConflict.localForm,
      versionConflict.remoteForm,
      conflictResolutions,
    );
  }, [versionConflict, conflictResolutions]);

  function applyConflictMerge() {
    if (!versionConflict?.remoteForm || !conflictMerge) return;
    const unresolved = conflictMerge.conflicts.filter(
      (item) => !conflictResolutions[item.path],
    );
    if (unresolved.length) return;

    const merged = conflictMerge.merged;
    const remoteSnapshot = getFormSnapshot(versionConflict.remoteForm);
    baselineFormRef.current = remoteSnapshot;
    setForm(merged);
    currentFormRef.current = merged;
    setVersionConflict(null);
    setConflictResolutions({});
    setAutoSaveStatus("idle");
    setAutoSaveRetryToken((token) => token + 1);
    try {
      localStorage.setItem(
        getRecoveryKey(activeFormId),
        JSON.stringify({
          identity: String(activeFormId),
          form: merged,
          updatedAt: new Date().toISOString(),
        }),
      );
    } catch (error) {
      console.warn("Unable to update recovery copy after conflict merge", error);
    }
  }

  async function assertServerVersionUnchanged(formId) {
    if (!formId || !baselineFormRef.current) return;
    const latestRecord = await getForm(formId);
    const latestForm = hydrateServerFormRecord(latestRecord);
    if (!latestForm) {
      const conflict = {
        message: "The latest server draft could not be identified. Saving is paused to protect your local changes.",
        detectedAt: new Date().toISOString(),
      };
      setVersionConflict(conflict);
      throw new Error(conflict.message);
    }
    const latestSnapshot = getFormSnapshot(latestForm);
    if (latestSnapshot !== baselineFormRef.current) {
      const conflict = {
        message: "This form was changed elsewhere after you opened it. Review the differences below and choose which value to keep for each concurrent change.",
        detectedAt: new Date().toISOString(),
        baseForm: JSON.parse(baselineFormRef.current),
        localForm: clone(currentFormRef.current),
        remoteForm: clone(latestForm),
      };
      setConflictResolutions({});
      setVersionConflict(conflict);
      throw new Error(conflict.message);
    }
  }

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

    pendingCreatedFormIdRef.current = String(id);
    setActiveFormId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("form", id);
    allowHistoryMutationRef.current = true;
    try {
      window.history.replaceState({}, "", url.toString());
    } finally {
      allowHistoryMutationRef.current = false;
    }
    return id;
  }

  async function saveDraftToAdminStore() {
    if (persistenceOperationRef.current) return;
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

    const submittedFormSnapshot = getFormSnapshot(form);
    const submittedApiSchema = toApiSchema(form);
    const submittedMetadata = {
      title: form.title.trim(),
      description: form.description || "",
      category: form.category || "General",
    };
    const saveSession = formSessionRef.current;
    persistenceOperationRef.current = "save";
    setSaving(true);
    try {
      const formId = await ensureServerForm();

      // Refuse stale writes when another session has changed the server draft.
      await assertServerVersionUnchanged(formId);

      // Persist the schema first, then synchronize the form resource metadata.
      // This applies equally to draft and published forms: editing a published
      // form is saved as a new editable draft, preserving published history.
      await saveFormDraft(formId, submittedApiSchema);
      await updateFormRequest(formId, submittedMetadata);

      // Do not report success until Laravel returns the saved schema.
      const refreshedRecord = await getForm(formId);
      const persistedSchema = getPersistedEditableSchema(refreshedRecord);
      if (!persistedSchema || !persistedValueMatches(persistedSchema, submittedApiSchema)) {
        throw new Error(
          "Laravel accepted the save request, but the refreshed form record does not contain the latest schema. The changes have not been verified as persisted. Please check the save-draft API response and backend version handling.",
        );
      }
      if (formSessionRef.current === saveSession) {
        baselineFormRef.current = submittedFormSnapshot;
      }
      // The user may continue editing while the request is in flight, or may
      // navigate to another form. Only clear recovery data for the same editing
      // session when its current canvas is exactly what was saved.
      if (
        formSessionRef.current === saveSession &&
        getFormSnapshot(currentFormRef.current) === submittedFormSnapshot
      ) {
        try {
          localStorage.removeItem(getRecoveryKey(formId));
          localStorage.removeItem(getRecoveryKey("new"));
        } catch (storageError) {
          console.warn("Unable to clear saved form recovery copy", storageError);
        }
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
      if (persistenceOperationRef.current === "save") {
        persistenceOperationRef.current = null;
      }
      if (formSessionRef.current === saveSession) setSaving(false);
    }
  }

  async function publishLocalVersion() {
    if (persistenceOperationRef.current) return;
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

    const publishSession = formSessionRef.current;
    const publishedSnapshot = getFormSnapshot(form);
    const publishedApiSchema = toApiSchema(form);
    const publishedMetadata = {
      title: form.title.trim(),
      description: form.description || "",
      category: form.category || "General",
    };
    persistenceOperationRef.current = "publish";
    setPublishing(true);
    try {
      const formId = await ensureServerForm();

      await assertServerVersionUnchanged(formId);
      await updateFormRequest(formId, publishedMetadata);

      const publishResult = await publishForm(formId, publishedApiSchema);

      // Refresh the authoritative record after publishing. The API response
      // alone may be a message wrapper rather than the persisted version.
      let publishedVersion = null;
      try {
        const refreshedRecord = await getForm(formId);
        publishedVersion = getPublishedFormVersion(refreshedRecord);
      } catch (refreshError) {
        console.warn("Form published, but version history could not be refreshed:", refreshError);
      }

      // A publish request may finish after the user has navigated to another
      // form. The server operation belongs to the original form, but its
      // completion must not display stale UI or alter the new form's state.
      if (formSessionRef.current !== publishSession) return;

      const versionLabel =
        getVersionLabel(publishedVersion) ||
        getVersionLabel(publishResult?.version || publishResult) ||
        publishResult?.version_number ||
        "";

      const hasNewerLocalEdits =
        getFormSnapshot(currentFormRef.current) !== publishedSnapshot;

      await Swal.fire({
        icon: "success",
        title: "Form published",
        text: hasNewerLocalEdits
          ? "The form version was published successfully. You made additional changes while publishing; those newer changes are still unsaved."
          : versionLabel
            ? `${versionLabel} has been published successfully.`
            : "The publish request was accepted. Refresh the form to verify its version history.",
      });
    } catch (error) {
      if (formSessionRef.current !== publishSession) return;
      console.error("Form publishing failed:", error);
      await Swal.fire({
        icon: "error",
        title: "Publishing failed",
        text: getApiErrorMessage(error),
      });
    } finally {
      if (persistenceOperationRef.current === "publish") {
        persistenceOperationRef.current = null;
      }
      if (formSessionRef.current === publishSession) setPublishing(false);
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
          "multi_select",
          "date",
          "time",
          "datetime",
          "datetime-local",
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
      "multi_select",
      "date",
      "time",
      "datetime",
      "datetime-local",
    ].includes(f.type),
  );
  // Repeatable fields are conditional targets at the parent-group level.
  // Row-scoped child rules are deliberately not part of this schema yet.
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
                          : autoSaveStatus === "saving"
                            ? "Autosaving to database…"
                            : autoSaveStatus === "saved"
                              ? "All changes saved automatically"
                              : versionConflict
                                ? "Server version conflict — saving paused"
                                : autoSaveStatus === "error"
                                  ? "Autosave failed — recovery copy retained"
                                : activeFormId && baselineFormRef.current &&
                                    getFormSnapshot(form) !== baselineFormRef.current
                                  ? "Changes pending autosave"
                                  : savedAt
                                    ? "Browser recovery copy updated"
                                    : "Unsaved changes"}
                  </span>
                  {autoSaveStatus === "error" && activeFormId && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => {
                        setAutoSaveStatus("idle");
                        setAutoSaveRetryToken((token) => token + 1);
                      }}
                    >
                      Retry autosave
                    </button>
                  )}
                </div>
                <p className="fb-subtitle">
                  {activeFormId
                    ? "Edit the existing form. Save changes as a draft or publish a new version."
                    : "Create and configure a form for your learners and staff."}
                </p>
                {versionConflict && (
                  <div className="alert alert-warning mt-2" role="alert">
                    <strong>Newer server version detected.</strong>{" "}
                    {versionConflict.message} Your local recovery copy is preserved.
                    {conflictMerge?.conflicts?.length > 0 && (
                      <div className="mt-3">
                        <p className="mb-2">
                          The following items changed both locally and on the server.
                          Choose which version to keep for each item.
                        </p>
                        <div className="fb-conflict-list">
                          {conflictMerge.conflicts.map((item) => (
                            <div className="border rounded p-2 mb-2" key={item.path}>
                              <strong className="d-block mb-2">{item.label}</strong>
                              <div className="small text-muted mb-2">
                                Original: {formatConflictValue(item.base)}
                              </div>
                              <label className="d-block mb-1">
                                <input
                                  type="radio"
                                  name={`conflict-${item.path}`}
                                  value="local"
                                  checked={conflictResolutions[item.path] === "local"}
                                  onChange={() => setConflictResolutions((current) => ({
                                    ...current,
                                    [item.path]: "local",
                                  }))}
                                />{" "}
                                Keep my local change: {formatConflictValue(item.local)}
                              </label>
                              <label className="d-block">
                                <input
                                  type="radio"
                                  name={`conflict-${item.path}`}
                                  value="remote"
                                  checked={conflictResolutions[item.path] === "remote"}
                                  onChange={() => setConflictResolutions((current) => ({
                                    ...current,
                                    [item.path]: "remote",
                                  }))}
                                />{" "}
                                Use server change: {formatConflictValue(item.remote)}
                              </label>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-success me-2"
                          disabled={conflictMerge.conflicts.some((item) => !conflictResolutions[item.path])}
                          onClick={applyConflictMerge}
                        >
                          Apply selected merge
                        </button>
                      </div>
                    )}
                    {conflictMerge && conflictMerge.conflicts.length === 0 && (
                      <div className="mt-2">
                        <p className="mb-2">
                          Your changes do not overlap with the server changes. They can be merged automatically.
                        </p>
                        <button
                          type="button"
                          className="btn btn-sm btn-success me-2"
                          onClick={applyConflictMerge}
                        >
                          Apply safe merge
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary ms-2"
                      onClick={async () => {
                        const choice = await Swal.fire({
                          icon: "warning",
                          title: "Load the latest server version?",
                          text: "Your current local edits will remain in the browser recovery copy, but the editor will reload the latest server version.",
                          showCancelButton: true,
                          confirmButtonText: "Load latest version",
                          cancelButtonText: "Keep editing",
                        });
                        if (choice.isConfirmed) {
                          setVersionConflict(null);
                          setConflictResolutions({});
                          setServerFormLoaded(false);
                          setLoadAttempt((attempt) => attempt + 1);
                        }
                      }}
                    >
                      Discard local edits and load latest
                    </button>
                  </div>
                )}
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
                    Boolean(versionConflict) ||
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
                    Boolean(versionConflict) ||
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
                          role="group"
                          tabIndex={0}
                          aria-label={`Form field ${index + 1}: ${field.label || typeLabel(field.type)}. Select to edit properties.`}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedFieldId(field.id);
                              setActiveTab("properties");
                            }
                          }}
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
                            <label htmlFor={`selected-field-label-${selectedField.id}`}>
                              {selectedField.type === "paragraph"
                                ? "Content"
                                : "Field label"}
                            </label>
                            <input
                              id={`selected-field-label-${selectedField.id}`}
                              className="form-control"
                              value={selectedField.label || ""}
                              onChange={(e) =>
                                updateField({ label: e.target.value })
                              }
                            />
                          </div>
                          <div className="fb-property">
                            <label htmlFor={`selected-field-key-${selectedField.id}`}>Field key</label>
                            <input
                              id={`selected-field-key-${selectedField.id}`}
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
                                                  ? renameChoiceOption(item, e.target.value)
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
                    {["select", "radio", "checkboxes", "multiselect", "multi_select"].includes(
                      selectedField.type,
                    ) && (
                      <div className="fb-property">
                        <label>Options</label>
                        <div className="fb-options-list">
                          {(selectedField.options || []).map(
                            (option, index) => (
                              <div key={`${selectedField.id}-choice-${index}`}>
                                <input
                                  className="form-control"
                                  value={option}
                                  onChange={(e) =>
                                    updateField({
                                      options: selectedField.options.map(
                                        (item, i) =>
                                          i === index ? renameChoiceOption(item, e.target.value) : item,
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
