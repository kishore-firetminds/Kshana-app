import type { Template as WhatsappTemplate } from "./types";

export type TemplateHeaderMedia = {
  kind: "IMAGE" | "VIDEO" | "DOCUMENT";
  url?: string;
  deliveryUrl?: string;
  name?: string;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonEmptyString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function previewUrl(value: unknown) {
  const url = nonEmptyString(value);
  if (!url) return undefined;
  if (/^\/(?![/\\])[^\\]*$/.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      !parsed.username &&
      !parsed.password
    ) {
      return url;
    }
  } catch {
    // Meta also returns opaque upload handles, which aren't browser URLs.
  }
  return undefined;
}

export function getTemplateHeaderMedia(
  template: Pick<WhatsappTemplate, "headerType" | "samplePayload">,
): TemplateHeaderMedia | undefined {
  const payload = asRecord(template.samplePayload);
  const composer = asRecord(payload?.composer);
  const header = Array.isArray(payload?.components)
    ? payload.components
        .map(asRecord)
        .find(
          (component) =>
            nonEmptyString(component?.type)?.toUpperCase() === "HEADER",
        )
    : undefined;
  const declaredType = (
    nonEmptyString(template.headerType) ?? nonEmptyString(composer?.headerType)
  )?.toUpperCase();
  const kind =
    declaredType && declaredType !== "MEDIA"
      ? declaredType
      : nonEmptyString(header?.format)?.toUpperCase();
  if (kind !== "IMAGE" && kind !== "VIDEO" && kind !== "DOCUMENT")
    return undefined;
  const example = asRecord(header?.example);
  const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
  const deliveryUrl = previewUrl(composer?.mediaUrl);
  return {
    kind,
    deliveryUrl,
    url:
      deliveryUrl ??
      previewUrl(first(example?.header_url)) ??
      previewUrl(first(example?.header_handle)),
    name: nonEmptyString(composer?.mediaName),
  };
}
