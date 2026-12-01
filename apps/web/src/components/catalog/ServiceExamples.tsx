import Link from "next/link";
import { Icon } from "@/components/studly/Icon";

export const serviceExampleNotice = "Демонстрационный пример. Заказ и оплата недоступны";

export const serviceExamples = [
  {
    slug: "math",
    kind: "math",
    symbol: "∑",
    subject: "Математика",
    title: "Подготовка к экзамену по математике",
    performer: "Мария Волкова",
    initials: "МВ",
    price: 1200,
    duration: 60,
    included: "По видеосвязи разбираем две задачи по производным и интегралам. Студент самостоятельно решает похожую задачу и получает обратную связь.",
    result: "Конспект с ходом разбора и одна задача для самостоятельной практики.",
  },
  {
    slug: "python",
    kind: "code",
    symbol: "{ }",
    subject: "Программирование",
    title: "Консультация по Python",
    performer: "Алексей Орлов",
    initials: "АО",
    price: 1500,
    duration: 60,
    included: "По видеосвязи разбираем один скрипт студента объёмом до 100 строк, читаем сообщения об ошибках и обсуждаем способы отладки.",
    result: "Заметки по разбору и короткие примеры кода для самостоятельной доработки.",
  },
  {
    slug: "graphics",
    kind: "career",
    symbol: "↗",
    subject: "Инженерная графика",
    title: "Разбор по инженерной графике",
    performer: "Ирина Белова",
    initials: "ИБ",
    price: 1400,
    duration: 60,
    included: "По видеосвязи разбираем построение трёх проекций детали и правила оформления учебного чертежа.",
    result: "Учебная схема с пояснениями для самостоятельного выполнения чертежа.",
  },
] as const;

const rubles = new Intl.NumberFormat("ru-RU");

export function serviceExamplePrice(price: number) {
  return `${rubles.format(price)} ₽`;
}

export function ServiceExamples() {
  return (
    <section className="page-section" aria-label="Примеры услуг">
      <div className="page-section-title"><h2>Примеры услуг</h2></div>
      <div className="service-grid">
        {serviceExamples.map(example => (
          <article key={example.slug} className="service-card" data-kind={example.kind}>
            <div className="service-cover">
              <span className="cover-label">{example.subject}</span>
              <span className="cover-symbol" aria-hidden="true">{example.symbol}</span>
            </div>
            <div className="card-body">
              <h3 className="service-title">{example.title}</h3>
              <p className="service-description">{serviceExampleNotice}</p>
              <div className="performer">
                <span className="avatar" aria-hidden="true">{example.initials}</span>
                <span className="performer-copy">
                  <strong className="performer-name">{example.performer}</strong>
                  <span className="performer-specialty">Тестовый профиль</span>
                </span>
              </div>
              <div className="card-bottom">
                <span className="price-block"><strong className="price">{serviceExamplePrice(example.price)}</strong></span>
                <span className="delivery"><Icon name="clock" />{example.duration} минут</span>
              </div>
              <Link className="detail-btn" href={`/examples/${example.slug}`} aria-label={`Посмотреть пример: ${example.title}`}>Посмотреть пример</Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
