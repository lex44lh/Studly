"use client";

import { useState } from "react";
import { helpTypes, subjects } from "@/lib/catalog/taxonomy";
import { CampusServiceCard } from "@/components/studly/CampusServiceCard";
import { examplePrice, serviceExamples } from "./service-examples";
import styles from "./service-examples.module.css";

export function ServiceExamples({ initialSubject = "" }: { initialSubject?: string } = {}) {
  const [subject, setSubject] = useState(subjects.some(value => value === initialSubject) ? initialSubject : "");
  const [format, setFormat] = useState("");
  const examples = serviceExamples.filter(example =>
    (!subject || example.subject === subject) && (!format || example.format === format));

  return (
    <>
      <p className="page-muted">Демонстрационные услуги. Заказ и оплата недоступны.</p>
      <div className={styles.filters}>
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
            {helpTypes.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        {(subject || format) && <button className="page-button-secondary" type="button" onClick={() => {
          setSubject("");
          setFormat("");
        }}>Сбросить фильтры примеров</button>}
      </div>
      {examples.length ? <ServiceExampleCards examples={examples} /> : <p className="page-muted" role="status">Примеров с такими фильтрами нет.</p>}
    </>
  );
}


export function ServiceExampleCards({ examples }: { examples: typeof serviceExamples }) {
  return <div className={`page-grid ${styles.grid}`}>
    {examples.map(example => (
      <CampusServiceCard key={example.id} exampleId={example.id} title={example.title}
        category={example.subject} helpType={example.format} seller={example.performer}
        price={`${examplePrice.format(example.price)} ₽`} duration={`${example.minutes} мин.`} />
    ))}
  </div>;
}
