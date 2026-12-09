import { parseSupportIntent } from "@/lib/api/support";
import { HelpChat } from "./HelpChat";
import { getApprovedLegalPublication } from "../rules/publication";
import styles from "../information.module.css";

type HelpQuery = { topic?: string | string[]; order?: string | string[]; chat?: string | string[] };

export default async function HelpPage({ searchParams }: { searchParams: Promise<HelpQuery> }) {
  const { topic, order, chat } = await searchParams;
  const intent = parseSupportIntent(topic, order, chat);
  const contact = getApprovedLegalPublication()?.operator.email ?? process.env.STUDLY_SUPPORT_EMAIL;
  const email = contact && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact) ? contact : undefined;
  return <div className={`campus-page ${styles.page}`}>
    <header className={styles.heading}><h1 className="page-heading">Поддержка</h1></header>
    <HelpChat email={email} intent={intent} />
  </div>;
}
