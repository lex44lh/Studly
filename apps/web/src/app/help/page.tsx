import { HelpChat } from "./HelpChat";
import { getApprovedLegalPublication } from "../rules/publication";
import styles from "../information.module.css";

export default function HelpPage() {
  const contact = getApprovedLegalPublication()?.operator.email ?? process.env.STUDLY_SUPPORT_EMAIL;
  const email = contact && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact) ? contact : undefined;
  return <div className={`campus-page ${styles.page}`}>
    <header className={styles.heading}><h1 className="page-heading">Поддержка</h1></header>
    <HelpChat email={email} />
  </div>;
}
