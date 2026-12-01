import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { examplePrice, serviceExamples } from "@/components/catalog/service-examples";
import styles from "../../information.module.css";

export const metadata: Metadata = {
  title: "Пример услуги — STUDLY",
  robots: { index: false, follow: true },
};

export function generateStaticParams() {
  return serviceExamples.map(({ id }) => ({ id }));
}

export default async function ServiceExamplePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const example = serviceExamples.find(item => item.id === id);
  if (!example) notFound();

  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <p className="page-eyebrow">{example.subject} · {example.format}</p>
        <h1 className="page-heading">{example.title}</h1>
        <p className="page-muted">Демонстрационный пример. Заказ и оплата недоступны.</p>
      </header>
      <article className={`page-panel ${styles.document}`}>
        <dl>
          <dt>Исполнитель</dt><dd>{example.performer} · Тестовый профиль</dd>
          <dt>Пример цены</dt><dd>{examplePrice.format(example.price)} ₽</dd>
          <dt>Продолжительность</dt><dd>{example.minutes} минут</dd>
        </dl>
        <section><h2>Что входит</h2><p>{example.details}</p></section>
        <section><h2>Что получит заказчик</h2><p>{example.result}</p></section>
      </article>
      <nav className="page-actions page-section" aria-label="Разделы каталога">
        <Link href="/examples" className="page-button-secondary">Все примеры</Link>
        <Link href="/search" className="page-button-secondary">Перейти в каталог</Link>
      </nav>
    </div>
  );
}
