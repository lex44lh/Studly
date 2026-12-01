"use client";

import { useState } from "react";
import Link from "next/link";
import { examplePrice, serviceExamples } from "./service-examples";
import styles from "./service-examples.module.css";

const subjects = [...new Set(serviceExamples.map(example => example.subject))];
const formats = [...new Set(serviceExamples.map(example => example.format))];

export function ServiceExamples({ filters = false }: { filters?: boolean }) {
  const [subject, setSubject] = useState("");
  const [format, setFormat] = useState("");
  const examples = serviceExamples.filter(example =>
    (!subject || example.subject === subject) && (!format || example.format === format));

  return (
    <>
      <p className="page-muted">Демонстрационные услуги. Заказ и оплата недоступны.</p>
      {filters && <div className={styles.filters}>
        <label>
          Предмет
          <select className="sort-select" value={subject} onChange={event => setSubject(event.target.value)}>
            <option value="">Все предметы</option>
            {subjects.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Вид помощи
          <select className="sort-select" value={format} onChange={event => setFormat(event.target.value)}>
            <option value="">Все виды помощи</option>
            {formats.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        {(subject || format) && <button className="page-button-secondary" type="button" onClick={() => {
          setSubject("");
          setFormat("");
        }}>Сбросить фильтры примеров</button>}
      </div>}
      {examples.length ? <div className={`page-grid ${styles.grid}`}>
        {examples.map(example => (
          <article className={`page-panel ${styles.card}`} key={example.id}>
            <p className="page-muted">{example.subject} · {example.format}</p>
            <h3>{example.title}</h3>
            <p>{example.performer} · Тестовый профиль</p>
            <p><strong>{examplePrice.format(example.price)} ₽</strong> · {example.minutes} мин.</p>
            <Link className="page-button-secondary" href={`/examples/${example.id}`} aria-label={`Посмотреть пример: ${example.title}`}>
              Посмотреть пример
            </Link>
          </article>
        ))}
      </div> : <p className="page-muted" role="status">Примеров с такими фильтрами нет.</p>}
    </>
  );
}
