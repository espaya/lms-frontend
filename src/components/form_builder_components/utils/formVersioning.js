function parseVersionNumber(version) {
  const raw = version?.version_number ?? version?.version ?? version?.number;
  if (raw == null || raw === "") return null;
  const match = String(raw).match(/\d+/);
  return match ? Number(match[0]) : null;
}

function parseVersionDate(version) {
  // A draft can be edited repeatedly without changing created_at. Its
  // updated_at is therefore the authoritative freshness signal. Published
  // versions generally have an immutable published_at timestamp.
  const raw =
    version?.updated_at ??
    version?.updatedAt ??
    version?.published_at ??
    version?.created_at ??
    version?.createdAt;
  const timestamp = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Pick the newest version deterministically. Prefer explicit version numbers,
 * then timestamps, then original API order as a final stable fallback.
 */
export function latestVersion(versions = [], status) {
  const candidates = (Array.isArray(versions) ? versions : [])
    .map((version, index) => ({ version, index }))
    .filter(({ version }) => !status || version?.status === status);

  candidates.sort((a, b) => {
    const aNumber = parseVersionNumber(a.version);
    const bNumber = parseVersionNumber(b.version);
    if (aNumber != null && bNumber != null && aNumber !== bNumber) {
      return bNumber - aNumber;
    }

    const aDate = parseVersionDate(a.version);
    const bDate = parseVersionDate(b.version);
    if (aDate != null && bDate != null && aDate !== bDate) {
      return bDate - aDate;
    }

    return b.index - a.index;
  });

  return candidates[0]?.version || null;
}

function unwrapFormRecord(record) {
  let current = record;
  // Laravel resources/controllers may wrap the form in one or more envelopes.
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== "object" || Array.isArray(current)) break;
    const nested =
      current.form ??
      current.record ??
      (current.data && !Array.isArray(current.data) ? current.data : null);
    if (!nested || nested === current || typeof nested !== "object") break;
    current = nested;
  }
  return current;
}

function resolveCurrentVersion(record, explicitVersion, status) {
  if (!explicitVersion || typeof explicitVersion !== "object") return null;
  if (explicitVersion.status && explicitVersion.status !== status) return null;
  if (explicitVersion.schema || !explicitVersion.id) return explicitVersion;

  const matching = (Array.isArray(record?.versions) ? record.versions : [])
    .find((version) => String(version.id) === String(explicitVersion.id));

  return matching ? { ...matching, ...explicitVersion } : explicitVersion;
}

function normalizeSchema(schema) {
  if (typeof schema === "string") {
    try {
      const parsed = JSON.parse(schema);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return schema && typeof schema === "object" ? schema : null;
}

function schemaFromRecord(record, expectedStatus) {
  if (!record || (record.status && record.status !== expectedStatus)) return null;

  const schema = normalizeSchema(
    record.schema ??
    record.form_schema ??
    record.definition ??
    record.form_definition ??
    record.current_schema ??
    record.schema_json ??
    null
  );

  if (schema) {
    return {
      id: record.current_version_id ?? record.version_id ?? null,
      status: expectedStatus,
      version_number: record.version_number ?? null,
      schema,
      created_at: record.updated_at ?? record.created_at ?? null,
    };
  }

  // Some API versions return the schema fields directly on the form resource.
  if (Array.isArray(record.pages)) {
    return {
      id: record.current_version_id ?? record.version_id ?? null,
      status: expectedStatus,
      version_number: record.version_number ?? null,
      schema: record,
      created_at: record.updated_at ?? record.created_at ?? null,
    };
  }

  return null;
}

function getVersion(record, expectedStatus, currentKeys, legacyKeys) {
  const explicit = currentKeys
    .map((key) => resolveCurrentVersion(record, record?.[key], expectedStatus))
    .find(Boolean);

  const versionList = latestVersion(record?.versions, expectedStatus);
  const explicitSchema = normalizeSchema(explicit?.schema);
  if (explicitSchema) return { ...explicit, schema: explicitSchema };
  const listedSchema = normalizeSchema(versionList?.schema);
  if (listedSchema) return { ...versionList, schema: listedSchema };

  for (const key of legacyKeys) {
    const candidate = record?.[key];
    if (candidate && typeof candidate === "object") {
      if (candidate.status && candidate.status !== expectedStatus) continue;
      const candidateSchema = normalizeSchema(
        candidate.schema ?? candidate.form_schema ?? candidate.definition
      );
      if (candidateSchema) return { ...candidate, schema: candidateSchema };
      const directSchema = normalizeSchema(candidate);
      if (directSchema && Array.isArray(directSchema.pages)) {
        return { status: expectedStatus, schema: directSchema };
      }
    }
  }

  return schemaFromRecord(record, expectedStatus);
}

export function getLatestDraftVersion(input) {
  const record = unwrapFormRecord(input);
  return getVersion(
    record,
    "draft",
    ["current_draft_version", "draft_version", "current_version"],
    ["draft", "current_draft", "latest_draft"],
  );
}

export function getPublishedFormVersion(input) {
  const record = unwrapFormRecord(input);
  return getVersion(
    record,
    "published",
    ["current_published_version", "published_version", "current_version"],
    ["published", "current_published", "latest_published"],
  );
}

/**
 * Builder/admin preview selects the most recently changed version. This is
 * important when a form was published after an older draft was left behind:
 * an obsolete draft must never mask a newer published version. A newly saved
 * draft wins as soon as its updated_at is newer than the published version.
 */
export function getEditableFormVersion(input) {
  const record = unwrapFormRecord(input);
  const draft = getLatestDraftVersion(record);
  const published = getPublishedFormVersion(record);

  if (!draft) return published;
  if (!published) return draft;

  const draftDate = parseVersionDate(draft);
  const publishedDate = parseVersionDate(published);
  if (draftDate != null && publishedDate != null) {
    return draftDate > publishedDate ? draft : published;
  }

  // Explicit current-draft pointers are meaningful when timestamps are absent.
  const hasExplicitDraft = [
    record?.current_draft_version,
    record?.draft_version,
  ].some((version) => version && String(version.id ?? "") === String(draft.id ?? ""));
  return hasExplicitDraft ? draft : published;
}

/** Respondent-facing views must never fall back to an unpublished draft. */
export function getPublishedFormSchema(record) {
  return getPublishedFormVersion(record)?.schema || null;
}

export function getVersionLabel(version) {
  const number = parseVersionNumber(version);
  return number == null ? "" : `v${number}`;
}
