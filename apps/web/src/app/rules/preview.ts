import draft from "./publication-draft.json";

export function getLegalPreviewSections(slug: string) {
  if (!Object.hasOwn(draft.documents, slug)) return null;
  return draft.documents[slug as keyof typeof draft.documents];
}

export function legalPreviewEnabled() {
  return process.env.NODE_ENV === "development" && process.env.STUDLY_LEGAL_PREVIEW === "1";
}
