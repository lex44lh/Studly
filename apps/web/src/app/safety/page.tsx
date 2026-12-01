import Link from "next/link";
import styles from "../information.module.css";

export default function SafetyPage() {
  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <h1 className="page-heading">Безопасность</h1>
      </header>
      <div className={`page-panel ${styles.document}`}>
        <section>
          <h2>Защитите аккаунт и личные данные</h2>
          <p>Проверяйте адрес сайта перед входом. Коды входа, пароли и данные банковской карты храните только у себя. Для учебной консультации отправляйте столько материалов, сколько нужно для разбора, и заранее убирайте из них чужие персональные данные.</p>
        </section>
        <section>
          <h2>Согласуйте условия в переписке</h2>
          <p>Уточните цену, срок и результат до начала работы. Сохраняйте договорённости в переписке по заказу, чтобы к ним можно было вернуться.</p>
        </section>
        <section>
          <h2>Оставайтесь на платформе</h2>
          <p>Ведите переписку и оформляйте заказ в STUDLY. Если возникнут разногласия, история заказа поможет разобраться в ситуации при обращении в поддержку. Когда оплата станет доступна, проводите её через STUDLY и не переводите деньги напрямую.</p>
        </section>
        <section>
          <h2>Проверяйте запросы на оплату</h2>
          <p>Онлайн-оплата на STUDLY пока недоступна. Если в чате вас просят оплатить заказ по внешней ссылке от имени STUDLY, не переходите по ней. Сохраните сообщение и номер заказа, если он есть.</p>
        </section>
      </div>
      <nav className="page-actions page-section" aria-label="Связанные разделы">
        <Link href="/rules" className="page-button-secondary">Документы STUDLY</Link>
        <Link href="/search" className="page-button-secondary">К каталогу</Link>
      </nav>
    </div>
  );
}
