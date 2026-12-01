import Link from "next/link";
import { Icon } from "@/components/studly/Icon";
import { demoMode } from "@/lib/data-mode";
import styles from "../information.module.css";
import { getApprovedLegalPublication, getLegalDocumentIndex } from "./publication";
import { legalPreviewEnabled } from "./preview";

const registeredOperator = {
  name: "ИП Пихельсон Александр Дмитриевич",
  inn: "262810778741",
  ogrnip: "326265100183719",
} as const;

export default function RulesPage() {
  const published = getApprovedLegalPublication();
  const preview = !published && legalPreviewEnabled();
  const approvedOperator = published?.operator;
  const operator = approvedOperator ?? (demoMode ? null : registeredOperator);

  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <p className="page-eyebrow">О платформе</p>
        <h1 className="page-heading">Документы STUDLY</h1>
        {preview && <p className={styles.status}>Черновики для согласования</p>}
      </header>
      <nav className={styles.links} aria-label="Документы платформы">
        {getLegalDocumentIndex().map(([id, title]) => (
          <Link key={id} className={styles.linkCard} href={`/rules/${id}`}>
            <span className={styles.cardIcon}><Icon name="book" /></span>
            <span><strong>{title}</strong>{!published && !preview && <small>Готовится к публикации</small>}</span>
            <Icon name="arrow" />
          </Link>
        ))}
      </nav>
      <section id="operator" className={`page-section page-panel ${styles.document}`} aria-labelledby="operator-title">
        <h2 id="operator-title">Контакты и реквизиты</h2>
        {operator ? <div>
          <p><strong>{operator.name}</strong></p>
          <dl>
            <dt>ИНН</dt><dd>{operator.inn}</dd>
            <dt>ОГРНИП</dt><dd>{operator.ogrnip}</dd>
            {approvedOperator?.address && <><dt>Адрес для корреспонденции</dt><dd>{approvedOperator.address}</dd></>}
            {approvedOperator?.phone && <><dt>Телефон поддержки</dt><dd><a href={`tel:${approvedOperator.phone.replace(/[^+\d]/g, "")}`}>{approvedOperator.phone}</a></dd></>}
            {approvedOperator?.email && <><dt>Электронная почта</dt><dd><a href={`mailto:${approvedOperator.email}`}>{approvedOperator.email}</a></dd></>}
          </dl>
        </div> : <p className="page-muted">Реквизиты для публичного сайта.</p>}
      </section>
    </div>
  );
}
