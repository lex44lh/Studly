// Abstract covers describe known categories; they never pretend to be seller photos.
export function coverFor(category?: string) {
  if (!category) return { kind: "code", symbol: "↗", label: "STUDLY · УСЛУГИ" };
  if (/программ/i.test(category)) return { kind: "code", symbol: "{ }", label: category };
  if (/видео/i.test(category)) return { kind: "video", symbol: "▶", label: category };
  if (/презентац|дизайн/i.test(category)) return { kind: "design", symbol: "Aa", label: category };
  if (/математ|репетитор/i.test(category)) return { kind: "math", symbol: "∑", label: category };
  return { kind: "career", symbol: "→", label: category };
}

export function CoverContent({ cover, children }: { cover: ReturnType<typeof coverFor>; children?: React.ReactNode }) {
  return <div className="service-cover"><span className="cover-label">{cover.label}</span><span className="cover-symbol" aria-hidden="true">{cover.symbol}</span>{children}</div>;
}

export function CampusServiceCover({ category, className }: { category?: string; className: string }) {
  const cover = coverFor(category);
  return <div className={`service-card ${className}`} data-kind={cover.kind} aria-hidden="true"><CoverContent cover={cover} /></div>;
}
