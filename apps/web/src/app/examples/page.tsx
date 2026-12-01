import type { Metadata } from "next";
import Link from "next/link";
import styles from "../information.module.css";

export const metadata: Metadata = {
  title: "Примеры услуг — STUDLY",
  robots: { index: false, follow: true },
};

const examples = [
  {
    id: "math",
    title: "Подготовка к экзамену по математике",
    subject: "Математика",
    format: "Подготовка к экзаменам",
    performer: "Мария Волкова",
    experience: "В примере Мария помогает студентам первого курса разобраться в математическом анализе.",
    details: "За 60 минут по видеосвязи исполнитель разбирает две задачи по производным и интегралам. Студент пробует решить похожее задание и получает обратную связь.",
    result: "Конспект с ходом разбора и одна задача для самостоятельной практики.",
    price: 1200,
  },
  {
    id: "python",
    title: "Консультация по программированию на Python",
    subject: "Программирование",
    format: "Репетиторство",
    performer: "Алексей Орлов",
    experience: "В примере Алексей объясняет основы Python и помогает читать сообщения об ошибках.",
    details: "За 60 минут по видеосвязи исполнитель вместе со студентом разбирает один его скрипт объёмом до 100 строк и показывает, как искать и исправлять ошибки.",
    result: "Заметки по разбору и короткие примеры кода для самостоятельной доработки.",
    price: 1500,
  },
  {
    id: "graphics",
    title: "Разбор задания по инженерной графике",
    subject: "Инженерная графика",
    format: "Помощь с заданиями",
    performer: "Ирина Белова",
    experience: "В примере Ирина помогает студентам освоить чтение и построение чертежей.",
    details: "За 60 минут по видеосвязи исполнитель объясняет построение трёх проекций одной детали и разбирает правила оформления учебного чертежа.",
    result: "Учебная схема с пояснениями, по которой студент сможет выполнить чертёж самостоятельно.",
    price: 1400,
  },
];

const rubles = new Intl.NumberFormat("ru-RU");

export default function ServiceExamplesPage() {
  return (
    <div className={`campus-page ${styles.page}`}>
      <header className={styles.heading}>
        <h1 className="page-heading">Примеры услуг</h1>
        <p className="page-muted">Здесь показано, как предложения исполнителей выглядят на STUDLY. Профили вымышленные, цены приведены для примера. Заказать и оплатить эти услуги нельзя.</p>
      </header>
      <div className={styles.links}>
        {examples.map(example => (
          <article key={example.id} className={`page-panel ${styles.document}`} aria-labelledby={`example-${example.id}`}>
            <div>
              <p className={styles.status}>{example.subject} · {example.format}</p>
              <h2 id={`example-${example.id}`}>{example.title}</h2>
              <p>Пример цены — <strong>{rubles.format(example.price)} ₽</strong></p>
            </div>
            <section>
              <h3>Что входит</h3>
              <p>{example.details}</p>
            </section>
            <section>
              <h3>Что получит студент</h3>
              <p>{example.result}</p>
            </section>
            <section>
              <h3>{example.performer}</h3>
              <p><strong>Тестовый профиль.</strong> {example.experience}</p>
            </section>
          </article>
        ))}
      </div>
      <nav className="page-actions" aria-label="Разделы каталога">
        <Link href="/search" className="page-button-secondary">Перейти в каталог</Link>
        <Link href="/support" className="page-button-secondary">Контакты и реквизиты</Link>
      </nav>
    </div>
  );
}
