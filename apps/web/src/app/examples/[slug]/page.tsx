import Link from "next/link";
import { notFound } from "next/navigation";
import { serviceExamples, serviceExampleNotice, serviceExamplePrice } from "@/components/catalog/ServiceExamples";
import styles from "../../information.module.css";

export default async function ServiceExamplePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const example = serviceExamples.find(item => item.slug === slug);
  if (!example) notFound();

  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <p className="page-eyebrow">{example.subject}</p>
        <h1 className="page-heading">{example.title}</h1>
        <p className={styles.status}>{serviceExampleNotice}</p>
      </header>
      <div className={`page-panel ${styles.document}`}>
        <dl>
          <dt>Исполнитель</dt><dd>{example.performer} · Тестовый профиль</dd>
          <dt>Пример цены</dt><dd>{serviceExamplePrice(example.price)}</dd>
          <dt>Продолжительность</dt><dd>{example.duration} минут</dd>
        </dl>
        <h2>Что входит</h2>
        <p>{example.included}</p>
        <h2>Что получит заказчик</h2>
        <p>{example.result}</p>
      </div>
      <nav className="page-actions" aria-label="Разделы каталога">
        <Link href="/examples" className="page-button-secondary">Все примеры</Link>
        <Link href="/search" className="page-button-secondary">Перейти в каталог</Link>
      </nav>
    </div>
  );
}
