import Link from "next/link";
import { Icon } from "@/components/studly/Icon";
import styles from "../information.module.css";
import { getLegalDocumentIndex } from "./publication";

export default function RulesPage() {
  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <p className="page-eyebrow">О платформе</p>
        <h1 className="page-heading">Документы STUDLY</h1>
      </header>
      <nav className={styles.links} aria-label="Документы платформы">
        {getLegalDocumentIndex().map(([id, title]) => (
          <Link key={id} className={styles.linkCard} href={`/rules/${id}`}>
            <span className={styles.cardIcon}><Icon name="book" /></span>
            <span><strong>{title}</strong></span>
            <Icon name="arrow" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
