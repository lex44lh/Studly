import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../../information.module.css";
import { getLegalDocument, getLegalDocumentInfo } from "../publication";
import { cookieInformation, getLegalPreviewSections, legalPreviewEnabled } from "../preview";

export default async function LegalDocumentPage({ params }: { params: Promise<{ document: string }> }) {
  const { document } = await params;
  const info = getLegalDocumentInfo(document);
  if (!info) notFound();
  const published = getLegalDocument(document);
  const preview = published ? null : getLegalPreviewSections(document);

  if (document === "data-consent" && !published && !preview) notFound();
  const cookies = document === "cookies";
  const sections = published?.sections ?? (cookies ? cookieInformation : preview);
  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <p className="page-eyebrow">Документы STUDLY</p>
        <h1 className="page-heading">{info.title}</h1>
        {published ? (
          <p className="page-muted">Редакция {published.version} от <time dateTime={published.effectiveDate}>{published.effectiveDate}</time></p>
        ) : !cookies && <p className={styles.status}>{preview && legalPreviewEnabled() ? "Черновик для согласования" : preview ? "Проект документа. Действующая редакция ещё не опубликована." : "Действующая редакция ещё не опубликована"}</p>}
      </header>
      <article className={`page-panel ${styles.document}`}>
        {sections ? sections.map(section => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            {section.text.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </section>
        )) : <p>{info.description}</p>}
      </article>
      <nav className="page-actions page-section" aria-label="Связанные разделы">
        <Link href="/rules" className="page-button-secondary">Все документы</Link>
        {document === "privacy" && (published || legalPreviewEnabled()) && <Link href="/rules/data-consent">Согласие на обработку данных профиля</Link>}
      </nav>
    </div>
  );
}
