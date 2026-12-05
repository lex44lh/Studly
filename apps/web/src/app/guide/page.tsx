import Link from "next/link";
import { guideTopics } from "./topics";
import styles from "../information.module.css";

export default function GuidePage() {
  return <div className={`campus-page ${styles.page}`}>
    <header className={styles.heading}><h1 className="page-heading">Как пользоваться STUDLY</h1></header>
    <div className={`page-panel ${styles.document}`}>
      <section><h2>Заказчикам</h2><p>Выберите услугу, обсудите результат и срок в чате и проверьте итоговую стоимость перед оформлением.</p></section>
      <section><h2>Исполнителям</h2><p>Заполните профиль, добавьте пример работы и пройдите проверку. Затем создайте услугу и отправьте её на модерацию.</p></section>
      <section id="faq"><h2>Частые вопросы</h2>
        {guideTopics.map(({ question, answer }) => <details key={question} className={styles.faq}><summary>{question}</summary><p>{answer}</p></details>)}
      </section>
      <nav className="page-actions" aria-label="Помощь"><Link className="page-button-secondary" href="/help">Открыть поддержку</Link><Link className="page-button-secondary" href="/safety">Безопасность</Link></nav>
    </div>
  </div>;
}
